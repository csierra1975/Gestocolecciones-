import * as z from 'zod';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';

/**
 * Segmento de ruta (tipo, proveedor o id externo): corto y sin caracteres especiales. Los ids de
 * las cartas llevan además puntos (`sv03.5-025`), `!` y los símbolos de algunos números de
 * coleccionista de Magic (`sld-1410★`).
 */
export const pathSegmentPipe = new ZodValidationPipe(z.string().regex(/^[\w-][\w.!★†‡Φ-]{0,39}$/u));
