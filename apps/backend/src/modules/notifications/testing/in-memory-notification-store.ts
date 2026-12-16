import type {
  NotificationCursor,
  NotificationPage,
  NotificationPageRequest,
  NotificationRepository,
} from '../application/ports/notification-repository.js';
import type { OutboxRepository } from '../application/ports/outbox-repository.js';
import { Notification, type NotificationProps } from '../domain/notification.js';
import { retryDelayMs, type OutboxEvent } from '../domain/outbox-event.js';

interface StoredEvent extends Omit<OutboxEvent, 'attempts'> {
  attempts: number;
  lockedUntil: Date | null;
  processedAt: Date | null;
  failedAt: Date | null;
}

/**
 * Fake en memoria del outbox y de los avisos. Van juntos porque `complete` toca los dos en
 * una sola operación, como la transacción de PostgreSQL.
 */
export class InMemoryNotificationStore implements OutboxRepository, NotificationRepository {
  private readonly events = new Map<string, StoredEvent>();
  private readonly rows = new Map<string, NotificationProps>();

  /** Para que un test haga fallar la entrega. */
  failNextComplete = false;

  enqueue(event: Omit<OutboxEvent, 'attempts'>): Promise<void> {
    this.events.set(event.id, {
      ...event,
      attempts: 0,
      lockedUntil: null,
      processedAt: null,
      failedAt: null,
    });
    return Promise.resolve();
  }

  claim(limit: number, now: Date, lockMs: number): Promise<OutboxEvent[]> {
    const claimed = [...this.events.values()]
      .filter(
        (e) =>
          !e.processedAt &&
          !e.failedAt &&
          (!e.lockedUntil || e.lockedUntil.getTime() <= now.getTime()),
      )
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
      .slice(0, limit);
    for (const event of claimed) {
      event.attempts += 1;
      event.lockedUntil = new Date(now.getTime() + lockMs);
    }
    return Promise.resolve(
      claimed.map(({ id, type, payload, createdAt, attempts }) => ({
        id,
        type,
        payload,
        createdAt,
        attempts,
      })),
    );
  }

  complete(eventId: string, created: readonly Notification[], now: Date): Promise<void> {
    if (this.failNextComplete) {
      this.failNextComplete = false;
      return Promise.reject(new Error('fallo simulado'));
    }
    for (const notification of created) {
      const p = notification.toProps();
      const duplicated = [...this.rows.values()].some(
        (row) => row.outboxEventId === p.outboxEventId && row.recipientId === p.recipientId,
      );
      if (!duplicated) this.rows.set(p.id, p);
    }
    const event = this.events.get(eventId);
    if (event) {
      event.processedAt = now;
      event.lockedUntil = null;
    }
    return Promise.resolve();
  }

  release(eventId: string, maxAttempts: number, now: Date): Promise<'retry' | 'failed'> {
    const event = this.events.get(eventId);
    if (!event || event.attempts >= maxAttempts) {
      if (event) {
        event.failedAt = now;
        event.lockedUntil = null;
      }
      return Promise.resolve('failed');
    }
    event.lockedUntil = new Date(now.getTime() + retryDelayMs(event.attempts));
    return Promise.resolve('retry');
  }

  page(request: NotificationPageRequest): Promise<NotificationPage> {
    const after: NotificationCursor | undefined = request.after;
    const ordered = [...this.rows.values()]
      .filter((row) => row.recipientId === request.recipientId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id))
      .filter(
        (row) =>
          !after ||
          row.createdAt.toISOString() < after.value ||
          (row.createdAt.toISOString() === after.value && row.id < after.id),
      );
    const last = ordered.length > request.limit ? ordered[request.limit - 1] : undefined;
    return Promise.resolve({
      items: ordered.slice(0, request.limit).map((row) => ({
        notification: Notification.restore(row),
        read: row.readAt !== null,
      })),
      next: last ? { value: last.createdAt.toISOString(), id: last.id } : null,
    });
  }

  unreadCount(recipientId: string): Promise<number> {
    return Promise.resolve(
      [...this.rows.values()].filter((row) => row.recipientId === recipientId && !row.readAt)
        .length,
    );
  }

  markRead(recipientId: string, id: string, at: Date): Promise<boolean> {
    const row = this.rows.get(id);
    if (!row || row.recipientId !== recipientId) return Promise.resolve(false);
    this.rows.set(id, { ...row, readAt: row.readAt ?? at });
    return Promise.resolve(true);
  }

  markAllRead(recipientId: string, at: Date): Promise<void> {
    for (const [id, row] of this.rows) {
      if (row.recipientId === recipientId && !row.readAt) this.rows.set(id, { ...row, readAt: at });
    }
    return Promise.resolve();
  }

  /** Olvida los avisos ya creados (los tests que preparan datos no quieren ver sus logros). */
  forgetNotifications(): void {
    this.rows.clear();
  }

  /** Estado del outbox para comprobarlo en tests. */
  outboxState(): { id: string; attempts: number; processed: boolean; failed: boolean }[] {
    return [...this.events.values()].map((e) => ({
      id: e.id,
      attempts: e.attempts,
      processed: e.processedAt !== null,
      failed: e.failedAt !== null,
    }));
  }
}
