import * as z from 'zod';

/**
 * Qué avisos llegan además por email (ADR 048). Todo empieza desactivado: nadie recibe correos
 * que no haya pedido.
 */
export const notificationPreferencesSchema = z.object({
  emailNewFollower: z.boolean(),
  emailNewComment: z.boolean(),
});
export type NotificationPreferences = z.infer<typeof notificationPreferencesSchema>;

/** PUT /me/notification-preferences: sustituye las preferencias completas. */
export const updateNotificationPreferencesRequestSchema = z.strictObject({
  emailNewFollower: z.boolean(),
  emailNewComment: z.boolean(),
});
export type UpdateNotificationPreferencesRequest = z.infer<
  typeof updateNotificationPreferencesRequestSchema
>;
