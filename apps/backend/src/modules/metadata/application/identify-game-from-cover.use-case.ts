import { COVER_PHOTO_MAX_BYTES } from '@gestocolecciones/contracts';
import type { RateLimiter } from '../../../shared-kernel/application/ports/rate-limiter.js';
import {
  ExternalServiceUnavailableError,
  TooManyRequestsError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { detectImageType } from '../../../shared-kernel/domain/image-signature.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { extractCoverClues } from '../domain/cover-text.js';
import type { GameCandidate, MetadataProviderId } from '../domain/game-metadata.js';
import type { LocalGameCatalog } from './ports/local-game-catalog.js';
import type { PlatformSlugs } from './ports/platform-slugs.js';
import type { TextRecognizer } from './ports/text-recognizer.js';
import type { SearchGames } from './search-games.use-case.js';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Candidatos que se piden al proveedor por cada texto probado. */
const RESULTS_LIMIT = 10;

export interface IdentifyGameFromCoverCommand {
  readonly userId: string;
  readonly image: Uint8Array;
}

export interface CoverIdentification {
  readonly titles: readonly string[];
  /** Texto con el que salieron los candidatos (o el primero probado si no salió nada). */
  readonly query: string | null;
  readonly platformId: string | null;
  readonly provider: MetadataProviderId | null;
  /** De dónde salieron los candidatos: nuestro catálogo compartido o el proveedor externo. */
  readonly source: 'catalog' | 'provider' | null;
  readonly items: readonly GameCandidate[];
}

export interface IdentifyGameFromCoverDeps {
  readonly recognizer: TextRecognizer;
  readonly local: LocalGameCatalog;
  readonly searchGames: SearchGames;
  readonly platforms: PlatformSlugs;
  readonly limiter: RateLimiter;
  /** Fotos que cada persona puede identificar al día: el OCR gasta CPU del servidor. */
  readonly scansPerDay: number;
}

const invalidPhoto = (code: string) => new ValidationError([{ path: 'photo', code }]);

/**
 * Identifica un juego a partir de la foto de su portada (ADR 065): lee el texto (OCR), saca
 * los títulos candidatos y la plataforma, y los busca primero en nuestro catálogo compartido
 * (juegos que alguien ya dio de alta) y, si ahí no hay nada, en los proveedores de metadatos
 * hasta que alguno da resultados. La foto no se guarda: solo vive durante la petición.
 */
export class IdentifyGameFromCover {
  constructor(private readonly deps: IdentifyGameFromCoverDeps) {}

  async execute(
    command: IdentifyGameFromCoverCommand,
  ): Promise<
    Result<
      CoverIdentification,
      ValidationError | TooManyRequestsError | ExternalServiceUnavailableError
    >
  > {
    const { recognizer, local, searchGames, platforms, limiter, scansPerDay } = this.deps;
    if (command.image.length > COVER_PHOTO_MAX_BYTES) return err(invalidPhoto('too_large'));
    if (!detectImageType(command.image)) return err(invalidPhoto('unsupported_type'));

    const decision = await limiter.hit(`cover-scans:${command.userId}`, scansPerDay, DAY_MS);
    if (!decision.allowed) {
      const seconds = Math.max(1, Math.ceil(decision.retryAfterMs / 1000));
      return err(new TooManyRequestsError(seconds, 'cover.daily_limit'));
    }

    const lines = await recognizer.recognize(command.image);
    if (!lines.ok) {
      return lines.error === 'invalid_image'
        ? err(invalidPhoto('invalid_image'))
        : err(new ExternalServiceUnavailableError('ocr', 'cover.ocr_unavailable'));
    }
    const clues = extractCoverClues(lines.value);
    const platformId = clues.platformSlug ? await platforms.idOf(clues.platformSlug) : null;
    const base = { titles: clues.titles, platformId };

    for (const title of clues.titles) {
      const known = await local.search(title, platformId, RESULTS_LIMIT);
      const first = known[0];
      if (first) {
        // Una sola atribución por respuesta: los del mismo proveedor que el más parecido.
        const items = known.filter((game) => game.provider === first.provider);
        return ok({ ...base, query: title, provider: first.provider, source: 'catalog', items });
      }
    }

    let provider: MetadataProviderId | null = null;
    for (const title of clues.titles) {
      const found = await searchGames.execute({
        text: title,
        ...(platformId ? { platformId } : {}),
        limit: RESULTS_LIMIT,
        // El catálogo ya se miró arriba con todos los títulos.
        skipCatalog: true,
      });
      if (!found.ok) {
        if (found.error.kind === 'validation') continue;
        return err(found.error);
      }
      provider = found.value.provider;
      if (found.value.items.length > 0) {
        return ok({
          ...base,
          query: title,
          provider,
          source: 'provider',
          items: found.value.items,
        });
      }
    }
    return ok({
      ...base,
      query: clues.titles[0] ?? null,
      provider,
      source: provider ? 'provider' : null,
      items: [],
    });
  }
}
