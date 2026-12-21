import { Logger } from '@nestjs/common';
import * as z from 'zod';
import { err, ok, type Result } from '../../../../shared-kernel/domain/result.js';
import type {
  SpeechTranscriber,
  TranscriptionFailure,
  TranscriptionRequest,
} from '../../application/ports/speech-transcriber.js';
import { AUDIO_EXTENSIONS } from '../../domain/audio-signature.js';
import type { HttpFetch } from '../http/allowlisted-fetch.js';

export interface OpenAiCompatibleOptions {
  /**
   * Base de la API, sin barra final: `https://api.openai.com/v1`, `https://api.groq.com/openai/v1`
   * o un Whisper propio (`http://speaches:8000/v1`). Sale de la configuración, nunca de una
   * petición.
   */
  readonly baseUrl: string;
  readonly apiKey: string | undefined;
  /** Modelo: `whisper-1`, `whisper-large-v3-turbo`, `Systran/faster-whisper-small`... */
  readonly model: string;
  /** Idioma en el que se habla (ISO 639-1): evita que lo adivine con frases cortas. */
  readonly language: string;
  readonly timeoutMs: number;
}

/** Respuesta `json` de `/audio/transcriptions`: solo nos interesa el texto. */
const transcriptionSchema = z.object({ text: z.string().max(5_000) });

/** Respuestas con las que el servicio dice que el audio no vale (no que esté caído). */
const REJECTED_AUDIO = new Set([400, 415, 422]);

/**
 * Transcripción con cualquier servicio compatible con la API de audio de OpenAI
 * (`POST /audio/transcriptions`, ADR 072): un Whisper propio (speaches, faster-whisper-server)
 * o uno externo (OpenAI, Groq). Manda la grabación tal cual, en multipart, con el idioma y
 * el vocabulario como pista (`prompt`). No sigue redirecciones.
 */
export class OpenAiCompatibleSpeechTranscriber implements SpeechTranscriber {
  private readonly logger = new Logger(OpenAiCompatibleSpeechTranscriber.name);
  private readonly endpoint: string;
  /** Para los logs: sin ruta ni credenciales. */
  private readonly origin: string;

  constructor(
    private readonly http: HttpFetch,
    private readonly options: OpenAiCompatibleOptions,
  ) {
    this.endpoint = `${options.baseUrl.replace(/\/+$/, '')}/audio/transcriptions`;
    this.origin = new URL(options.baseUrl).origin;
  }

  async transcribe(request: TranscriptionRequest): Promise<Result<string, TranscriptionFailure>> {
    const form = new FormData();
    const file = new Blob([request.audio.slice().buffer], { type: request.type });
    form.append('file', file, `voice.${AUDIO_EXTENSIONS[request.type]}`);
    form.append('model', this.options.model);
    form.append('language', this.options.language);
    form.append('response_format', 'json');
    form.append('temperature', '0');
    if (request.vocabulary.length > 0) form.append('prompt', request.vocabulary.join(', '));

    const headers: Record<string, string> = { accept: 'application/json' };
    if (this.options.apiKey) headers['authorization'] = `Bearer ${this.options.apiKey}`;

    try {
      const response = await this.http(this.endpoint, {
        method: 'POST',
        headers,
        body: form,
        redirect: 'error',
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
      if (REJECTED_AUDIO.has(response.status)) return err('invalid_audio');
      if (!response.ok) {
        this.logger.warn(this.describeStatus(response.status));
        return err('unavailable');
      }
      const parsed = transcriptionSchema.safeParse(await response.json());
      if (!parsed.success) {
        this.logger.warn('Respuesta de transcripción no válida');
        return err('unavailable');
      }
      return ok(parsed.data.text.trim());
    } catch (error) {
      this.logger.warn(this.describeFailure(error));
      return err('unavailable');
    }
  }

  /** El log dice qué revisar; a la persona le basta con saber que ahora no funciona. */
  private describeStatus(status: number): string {
    const answer = `El servicio de transcripción (${this.origin}) respondió ${String(status)}`;
    if (status === 404) {
      return `${answer}: no tiene el modelo «${this.options.model}» (SPEECH_MODEL) o la ruta de SPEECH_API_URL no es correcta`;
    }
    if (status === 401 || status === 403) return `${answer}: revisa SPEECH_API_KEY`;
    return answer;
  }

  private describeFailure(error: unknown): string {
    if (error instanceof Error && error.name === 'TimeoutError') {
      return `El servicio de transcripción (${this.origin}) no terminó en ${String(this.options.timeoutMs)} ms (SPEECH_TIMEOUT_MS)`;
    }
    return `No se pudo usar el servicio de transcripción (${this.origin}): ${failureCode(error)}. Comprueba que está arrancado y que SPEECH_API_URL es correcta`;
  }
}

/** `fetch` esconde el motivo (`ECONNREFUSED`, `ENOTFOUND`...) en la causa del error. */
function failureCode(error: unknown): string {
  if (!(error instanceof Error)) return 'error';
  const { cause } = error;
  if (cause instanceof Error && 'code' in cause && typeof cause.code === 'string') {
    return cause.code;
  }
  return error.name;
}

/** Sin servicio configurado, el alta por voz responde que no está disponible. */
export class UnconfiguredSpeechTranscriber implements SpeechTranscriber {
  transcribe(): Promise<Result<string, TranscriptionFailure>> {
    return Promise.resolve(err('not_configured'));
  }
}
