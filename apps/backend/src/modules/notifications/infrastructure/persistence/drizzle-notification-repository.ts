import { and, count, desc, eq, isNull, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type {
  NotificationPage,
  NotificationPageRequest,
  NotificationRepository,
} from '../../application/ports/notification-repository.js';
import { NOTIFICATION_TYPES, Notification } from '../../domain/notification.js';
import { notifications, type NotificationRow } from './notifications.schema.js';

export class DrizzleNotificationRepository implements NotificationRepository {
  constructor(private readonly db: Database) {}

  async page(request: NotificationPageRequest): Promise<NotificationPage> {
    const conditions: SQL[] = [eq(notifications.recipientId, request.recipientId)];
    if (request.after) {
      conditions.push(
        sql`(${notifications.createdAt}, ${notifications.id}) < (${new Date(request.after.value)}, ${request.after.id})`,
      );
    }
    const rows = await this.db
      .select()
      .from(notifications)
      .where(and(...conditions))
      .orderBy(desc(notifications.createdAt), desc(notifications.id))
      .limit(request.limit + 1);
    const last = rows.length > request.limit ? rows[request.limit - 1] : undefined;
    return {
      items: rows.slice(0, request.limit).map((row) => ({
        notification: toNotification(row),
        read: row.readAt !== null,
      })),
      next: last ? { value: last.createdAt.toISOString(), id: last.id } : null,
    };
  }

  async unreadCount(recipientId: string): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(notifications)
      .where(and(eq(notifications.recipientId, recipientId), isNull(notifications.readAt)));
    return row?.total ?? 0;
  }

  async markRead(recipientId: string, id: string, at: Date): Promise<boolean> {
    const found = await this.db
      .update(notifications)
      .set({ readAt: sql`coalesce(${notifications.readAt}, ${at})` })
      .where(and(eq(notifications.id, id), eq(notifications.recipientId, recipientId)))
      .returning({ id: notifications.id });
    return found.length === 1;
  }

  async markAllRead(recipientId: string, at: Date): Promise<void> {
    await this.db
      .update(notifications)
      .set({ readAt: at })
      .where(and(eq(notifications.recipientId, recipientId), isNull(notifications.readAt)));
  }
}

function toNotification(row: NotificationRow): Notification {
  const type = NOTIFICATION_TYPES.find((candidate) => candidate === row.type);
  if (!type) {
    throw new Error(`Tipo de aviso no válido: ${row.type}`);
  }
  return Notification.restore({
    id: row.id,
    recipientId: row.recipientId,
    type,
    payload: row.payload,
    outboxEventId: row.outboxEventId,
    createdAt: row.createdAt,
    readAt: row.readAt,
  });
}
