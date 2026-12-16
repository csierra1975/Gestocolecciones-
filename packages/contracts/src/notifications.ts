import * as z from 'zod';
import { profileSummarySchema } from './profiles.js';

export const notificationTypeSchema = z.enum(['new_follower', 'new_comment', 'wishlist_match']);
export type NotificationType = z.infer<typeof notificationTypeSchema>;

/**
 * Un aviso para la persona autenticada. `collectionId` e `itemId` sirven para enlazar al
 * contenido comentado; en un seguimiento nuevo son null.
 */
export const notificationSchema = z.object({
  id: z.uuid(),
  type: notificationTypeSchema,
  createdAt: z.iso.datetime(),
  read: z.boolean(),
  actor: profileSummarySchema,
  collectionId: z.uuid().nullable(),
  itemId: z.uuid().nullable(),
  /** En `wishlist_match`, el anuncio del tablón que encaja con un deseo, y su título. */
  adId: z.uuid().nullable(),
  adTitle: z.string().nullable(),
});
export type Notification = z.infer<typeof notificationSchema>;

/** GET /me/notifications. */
export const listNotificationsQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(50).default(20),
  cursor: z.string().max(500).optional(),
});
export type ListNotificationsQuery = z.input<typeof listNotificationsQuerySchema>;

export const notificationPageSchema = z.object({
  items: z.array(notificationSchema),
  nextCursor: z.string().nullable(),
  /** Avisos sin leer en total, no solo los de esta página. */
  unread: z.number().int(),
});
export type NotificationPage = z.infer<typeof notificationPageSchema>;
