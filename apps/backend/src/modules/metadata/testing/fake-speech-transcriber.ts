import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type {
  SpeechTranscriber,
  TranscriptionFailure,
  TranscriptionRequest,
} from '../application/ports/speech-transcriber.js';
import { detectAudioType } from '../domain/audio-signature.js';

/**
 * Transcriptor en memoria para tests y e2e: a cualquier audio con firma válida le «oye» el
 * texto configurado; lo demás es `invalid_audio`. `failure` simula que el servicio falla o no
 * está configurado.
 */
export class FakeSpeechTranscriber implements SpeechTranscriber {
  failure: TranscriptionFailure | null = null;
  readonly requests: TranscriptionRequest[] = [];

  constructor(public text = '') {}

  transcribe(request: TranscriptionRequest): Promise<Result<string, TranscriptionFailure>> {
    this.requests.push(request);
    if (this.failure) return Promise.resolve(err(this.failure));
    if (!detectAudioType(request.audio)) return Promise.resolve(err('invalid_audio'));
    return Promise.resolve(ok(this.text));
  }
}
