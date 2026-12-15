import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type {
  NotificationCursor,
  NotificationPage,
  NotificationRepository,
} from './ports/notification-repository.js';

export interface NotificationsView extends NotificationPage {
  readonly unread: number;
}

/** Los avisos de la persona autenticada, del más reciente al más antiguo, con el total sin leer. */
export class ListNotifications {
  constructor(private readonly notifications: NotificationRepository) {}

  async execute(query: {
    userId: string;
    limit: number;
    after?: NotificationCursor;
  }): Promise<NotificationsView> {
    const [page, unread] = await Promise.all([
      this.notifications.page({
        recipientId: query.userId,
        limit: query.limit,
        ...(query.after ? { after: query.after } : {}),
      }),
      this.notifications.unreadCount(query.userId),
    ]);
    return { ...page, unread };
  }
}

/** Marca un aviso propio como leído. Un aviso ajeno o inexistente es un 404. Idempotente. */
export class MarkNotificationRead {
  constructor(
    private readonly notifications: NotificationRepository,
    private readonly clock: Clock,
  ) {}

  async execute(command: { userId: string; id: string }): Promise<Result<void, NotFoundError>> {
    const found = await this.notifications.markRead(command.userId, command.id, this.clock.now());
    return found ? ok(undefined) : err(new NotFoundError('notification_not_found'));
  }
}

/** Marca como leídos todos los avisos propios. */
export class MarkAllNotificationsRead {
  constructor(
    private readonly notifications: NotificationRepository,
    private readonly clock: Clock,
  ) {}

  execute(command: { userId: string }): Promise<void> {
    return this.notifications.markAllRead(command.userId, this.clock.now());
  }
}
