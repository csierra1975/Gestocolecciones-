import type { NotificationHub, NotificationSink } from '../application/ports/notification-hub.js';
import type { Notification } from '../domain/notification.js';

/** Como mucho tantas conexiones abiertas por persona: al pasarse, la más antigua se cierra. */
export const MAX_STREAMS_PER_USER = 3;

/** Reparto de avisos en el propio proceso (ADR 041: con varias réplicas haría falta Redis). */
export class InProcessNotificationHub implements NotificationHub {
  private readonly sinks = new Map<string, Set<NotificationSink>>();

  subscribe(userId: string, sink: NotificationSink): () => void {
    const own = this.sinks.get(userId) ?? new Set<NotificationSink>();
    this.sinks.set(userId, own);
    own.add(sink);
    while (own.size > MAX_STREAMS_PER_USER) {
      const oldest = own.values().next().value;
      if (oldest === undefined) break;
      own.delete(oldest);
      oldest.close();
    }
    return () => {
      own.delete(sink);
      if (own.size === 0) this.sinks.delete(userId);
    };
  }

  publish(notification: Notification, unread: number): void {
    for (const sink of this.sinks.get(notification.recipientId) ?? []) {
      sink.send(notification, unread);
    }
  }

  closeAll(): void {
    for (const own of this.sinks.values()) {
      for (const sink of own) sink.close();
    }
    this.sinks.clear();
  }
}
