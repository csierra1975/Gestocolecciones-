import { detectImageType } from '../../../shared-kernel/domain/image-signature.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type {
  TextRecognitionFailure,
  TextRecognizer,
} from '../application/ports/text-recognizer.js';
import type { RecognizedLine } from '../domain/cover-text.js';

/**
 * OCR en memoria para tests y e2e: a cualquier imagen con firma válida le «lee» las líneas
 * configuradas; lo demás es `invalid_image`. `failing = true` simula que el OCR no responde.
 */
export class FakeTextRecognizer implements TextRecognizer {
  failing = false;
  calls = 0;

  constructor(public lines: readonly RecognizedLine[] = []) {}

  recognize(image: Uint8Array): Promise<Result<readonly RecognizedLine[], TextRecognitionFailure>> {
    this.calls += 1;
    if (this.failing) return Promise.resolve(err('unavailable'));
    if (!detectImageType(image)) return Promise.resolve(err('invalid_image'));
    return Promise.resolve(ok(this.lines));
  }
}
