import * as z from 'zod';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';

/** Segmento de ruta (tipo, proveedor o id externo): corto y sin caracteres especiales. */
export const pathSegmentPipe = new ZodValidationPipe(z.string().regex(/^[\w-]{1,40}$/));
