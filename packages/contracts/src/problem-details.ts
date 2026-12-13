import * as z from 'zod';

/**
 * Formato de error de la API (RFC 9457, Problem Details).
 * `code` es una clave estable que el frontend traduce; la API no devuelve textos de interfaz.
 */
export const problemDetailsSchema = z.object({
  type: z.string(),
  title: z.string(),
  status: z.number().int().min(400).max(599),
  code: z.string(),
  detail: z.string().optional(),
  instance: z.string().optional(),
  correlationId: z.string().optional(),
  errors: z
    .array(z.object({ path: z.string(), code: z.string(), message: z.string().optional() }))
    .optional(),
});
export type ProblemDetails = z.infer<typeof problemDetailsSchema>;

export const API_PREFIX = '/api/v1';
export const CORRELATION_ID_HEADER = 'x-request-id';
