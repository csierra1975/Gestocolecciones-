import * as z from 'zod';

/**
 * Logros que concede la app (ADR 059). Cada código es una regla del módulo achievements; añadir
 * uno es añadir una regla y su texto en los idiomas.
 */
export const ACHIEVEMENT_CODES = [
  'first_item',
  'catalog_100',
  'set_completed',
  'first_trade',
  'trader_10',
  'critic_50',
  'challenge_winner',
] as const;
export const achievementCodeSchema = z.enum(ACHIEVEMENT_CODES);
export type AchievementCode = z.infer<typeof achievementCodeSchema>;

/** Un logro en mi lista: todos aparecen, conseguidos (con fecha) o pendientes. */
export const myAchievementSchema = z.object({
  code: achievementCodeSchema,
  /** Cuándo se consiguió, o null si todavía no. */
  earnedAt: z.iso.datetime().nullable(),
  /** Si lo he ocultado de mi perfil público. */
  hidden: z.boolean(),
});
export type MyAchievement = z.infer<typeof myAchievementSchema>;

/** GET /me/achievements */
export const myAchievementListSchema = z.object({ items: z.array(myAchievementSchema) });
export type MyAchievementList = z.infer<typeof myAchievementListSchema>;

/** PUT /me/achievements/{code}: enseña u oculta un logro conseguido en el perfil público. */
export const achievementVisibilityRequestSchema = z.strictObject({ hidden: z.boolean() });
export type AchievementVisibilityRequest = z.infer<typeof achievementVisibilityRequestSchema>;

/** Un logro en un perfil público: solo los conseguidos y no ocultos. */
export const publicAchievementSchema = z.object({
  code: achievementCodeSchema,
  earnedAt: z.iso.datetime(),
});
export type PublicAchievement = z.infer<typeof publicAchievementSchema>;

/** GET /profiles/{handle}/achievements */
export const publicAchievementListSchema = z.object({ items: z.array(publicAchievementSchema) });
export type PublicAchievementList = z.infer<typeof publicAchievementListSchema>;
