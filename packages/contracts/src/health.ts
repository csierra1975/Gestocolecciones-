import * as z from 'zod';

/** Estado de una dependencia comprobada por el health check. */
export const componentStatusSchema = z.enum(['up', 'down']);
export type ComponentStatus = z.infer<typeof componentStatusSchema>;

export const healthComponentSchema = z.object({
  name: z.string().min(1),
  status: componentStatusSchema,
  latencyMs: z.number().nonnegative().optional(),
});
export type HealthComponent = z.infer<typeof healthComponentSchema>;

/** Respuesta de GET /api/v1/health/ready. */
export const healthReportSchema = z.object({
  status: componentStatusSchema,
  checkedAt: z.iso.datetime(),
  components: z.array(healthComponentSchema),
});
export type HealthReport = z.infer<typeof healthReportSchema>;

/** Respuesta de GET /api/v1/health (liveness). */
export const livenessSchema = z.object({
  status: z.literal('up'),
  version: z.string(),
});
export type Liveness = z.infer<typeof livenessSchema>;
