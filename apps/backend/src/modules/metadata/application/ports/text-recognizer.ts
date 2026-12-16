import type { Result } from '../../../../shared-kernel/domain/result.js';
import type { RecognizedLine } from '../../domain/cover-text.js';

/** Por qué no se pudo leer el texto de una imagen. */
export type TextRecognitionFailure = 'invalid_image' | 'unavailable';

/**
 * Lee el texto de una foto (OCR). Hoy, Tesseract en nuestro servidor; mañana podría ser un
 * servicio de visión externo sin tocar los casos de uso (ADR 065).
 */
export interface TextRecognizer {
  recognize(image: Uint8Array): Promise<Result<readonly RecognizedLine[], TextRecognitionFailure>>;
}

export const TEXT_RECOGNIZER = Symbol('TextRecognizer');
