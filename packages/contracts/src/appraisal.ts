import * as z from 'zod';

/** GET /collections/{id}/appraisal: idioma del informe (por defecto, español). */
export const appraisalQuerySchema = z.strictObject({
  lang: z.enum(['es', 'en']).default('es'),
});
export type AppraisalQuery = z.infer<typeof appraisalQuerySchema>;
