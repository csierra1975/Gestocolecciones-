import type { Result } from '../../../../shared-kernel/domain/result.js';
import type { AudioType } from '../../domain/audio-signature.js';

/**
 * Por qué no se pudo transcribir: el audio no se entiende (`invalid_audio`), el servicio no
 * responde (`unavailable`) o no hay servicio configurado (`not_configured`).
 */
export type TranscriptionFailure = 'invalid_audio' | 'unavailable' | 'not_configured';

export interface TranscriptionRequest {
  readonly audio: Uint8Array;
  readonly type: AudioType;
  /** Palabras que es probable oír (plataformas, ediciones): mejoran el reconocimiento. */
  readonly vocabulary: readonly string[];
}

/**
 * Pasa a texto lo que una persona dice (ADR 071). Hoy, un servicio compatible con la API de
 * transcripción de OpenAI (Whisper en nuestro servidor o uno externo); se puede cambiar sin
 * tocar los casos de uso.
 */
export interface SpeechTranscriber {
  transcribe(request: TranscriptionRequest): Promise<Result<string, TranscriptionFailure>>;
}

export const SPEECH_TRANSCRIBER = Symbol('SpeechTranscriber');
