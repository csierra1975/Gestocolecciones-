import { VOICE_NOTE_MAX_BYTES } from '@gestocolecciones/contracts';
import type { RateLimiter } from '../../../shared-kernel/application/ports/rate-limiter.js';
import {
  ExternalServiceUnavailableError,
  TooManyRequestsError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { detectAudioType } from '../domain/audio-signature.js';
import type { GameCandidate, MetadataProviderId } from '../domain/game-metadata.js';
import {
  extractVoiceClues,
  rankByVoice,
  VOICE_VOCABULARY,
  type GameCompleteness,
  type GameFormat,
} from '../domain/voice-text.js';
import type { PlatformSlugs } from './ports/platform-slugs.js';
import type { SpeechTranscriber } from './ports/speech-transcriber.js';
import type { SearchGames } from './search-games.use-case.js';

const DAY_MS = 24 * 60 * 60 * 1000;
const RESULTS_LIMIT = 10;
/** Por debajo de esto, la búsqueda no admite el texto (GameQuery). */
const MIN_QUERY_LENGTH = 2;

export interface IdentifyGameFromVoiceCommand {
  readonly userId: string;
  readonly audio: Uint8Array;
}

/** Datos de la copia que se dijeron, con los valores de los campos del tipo Videojuegos. */
export interface VoiceCopyHints {
  readonly format: GameFormat | null;
  readonly completeness: GameCompleteness | null;
  readonly edition: string | null;
}

export interface VoiceIdentification {
  readonly transcript: string;
  /** Título que se buscó, sacado de la transcripción; null si no se entendió ninguno. */
  readonly query: string | null;
  readonly platformId: string | null;
  readonly releaseYear: number | null;
  readonly copy: VoiceCopyHints;
  readonly provider: MetadataProviderId | null;
  readonly source: 'catalog' | 'provider' | null;
  readonly items: readonly GameCandidate[];
}

export interface IdentifyGameFromVoiceDeps {
  readonly transcriber: SpeechTranscriber;
  readonly searchGames: SearchGames;
  readonly platforms: PlatformSlugs;
  readonly limiter: RateLimiter;
  /** Grabaciones que cada persona puede transcribir al día: cada una cuesta CPU o dinero. */
  readonly notesPerDay: number;
}

const invalidAudio = (code: string) => new ValidationError([{ path: 'audio', code }]);

/**
 * Identifica un juego a partir de lo que la persona dice (ADR 071): transcribe la grabación,
 * saca el título y los detalles (plataforma, año, edición, formato, estado), busca el título
 * como la búsqueda escrita (primero en nuestro catálogo, ADR 069) y ordena los candidatos
 * para que salgan primero los que encajan con lo dicho. La grabación no se guarda.
 */
export class IdentifyGameFromVoice {
  constructor(private readonly deps: IdentifyGameFromVoiceDeps) {}

  async execute(
    command: IdentifyGameFromVoiceCommand,
  ): Promise<
    Result<
      VoiceIdentification,
      ValidationError | TooManyRequestsError | ExternalServiceUnavailableError
    >
  > {
    const { transcriber, searchGames, platforms, limiter, notesPerDay } = this.deps;
    if (command.audio.length > VOICE_NOTE_MAX_BYTES) return err(invalidAudio('too_large'));
    const type = detectAudioType(command.audio);
    if (!type) return err(invalidAudio('unsupported_type'));

    const decision = await limiter.hit(`voice-notes:${command.userId}`, notesPerDay, DAY_MS);
    if (!decision.allowed) {
      const seconds = Math.max(1, Math.ceil(decision.retryAfterMs / 1000));
      return err(new TooManyRequestsError(seconds, 'voice.daily_limit'));
    }

    const transcribed = await transcriber.transcribe({
      audio: command.audio,
      type,
      vocabulary: VOICE_VOCABULARY,
    });
    if (!transcribed.ok) {
      switch (transcribed.error) {
        case 'invalid_audio':
          return err(invalidAudio('invalid_audio'));
        case 'not_configured':
          return err(new ExternalServiceUnavailableError('speech', 'voice.not_configured'));
        default:
          return err(new ExternalServiceUnavailableError('speech', 'voice.unavailable'));
      }
    }

    const transcript = transcribed.value.trim();
    const clues = extractVoiceClues(transcript);
    const platformId = clues.platformSlug ? await platforms.idOf(clues.platformSlug) : null;
    const base = {
      transcript,
      query: clues.title,
      platformId,
      releaseYear: clues.releaseYear,
      copy: { format: clues.format, completeness: clues.completeness, edition: clues.edition },
    };
    if (!clues.title || clues.title.length < MIN_QUERY_LENGTH) {
      return ok({ ...base, provider: null, source: null, items: [] });
    }

    const found = await searchGames.execute({
      text: clues.title,
      ...(platformId ? { platformId } : {}),
      limit: RESULTS_LIMIT,
    });
    if (!found.ok) {
      // Un título que la búsqueda no admite no es un fallo: la persona lo corrige a mano.
      if (found.error.kind === 'validation') {
        return ok({ ...base, provider: null, source: null, items: [] });
      }
      return err(found.error);
    }
    const items = rankByVoice(found.value.items, {
      releaseYear: clues.releaseYear,
      platformId,
      edition: clues.edition,
    });
    return ok({ ...base, provider: found.value.provider, source: found.value.source, items });
  }
}
