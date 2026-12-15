import type { Notification } from '../../domain/notification.js';

export interface NotificationCursor {
  readonly value: string;
  readonly id: string;
}

export interface NotificationPageRequest {
  readonly recipientId: string;
  readonly limit: number;
  readonly after?: NotificationCursor;
}

export interface NotificationPage {
  readonly items: readonly { notification: Notification; read: boolean }[];
  readonly next: NotificationCursor | null;
}

export interface NotificationRepository {
  /** Del más reciente al más antiguo. */
  page(request: NotificationPageRequest): Promise<NotificationPage>;
  unreadCount(recipientId: string): Promise<number>;
  /** `false` si el aviso no existe o es de otra persona. Idempotente. */
  markRead(recipientId: string, id: string, at: Date): Promise<boolean>;
  markAllRead(recipientId: string, at: Date): Promise<void>;
}

export const NOTIFICATION_REPOSITORY = Symbol('NotificationRepository');
