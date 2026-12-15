import type { Notification } from '../../domain/notification.js';

/** Una conexión abierta (SSE) de una persona. */
export interface NotificationSink {
  send(notification: Notification, unread: number): void;
  /** Cierra la conexión (la sustituyen otras o vence). */
  close(): void;
}

/** Reparte los avisos nuevos a las conexiones abiertas de cada persona. */
export interface NotificationHub {
  /** Registra una conexión y devuelve cómo darla de baja. */
  subscribe(userId: string, sink: NotificationSink): () => void;
  publish(notification: Notification, unread: number): void;
  closeAll(): void;
}

export const NOTIFICATION_HUB = Symbol('NotificationHub');
