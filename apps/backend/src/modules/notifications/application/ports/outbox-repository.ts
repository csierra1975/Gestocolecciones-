import type { Notification } from '../../domain/notification.js';
import type { OutboxEvent } from '../../domain/outbox-event.js';

/** Puerto del outbox: eventos pendientes de convertirse en avisos. */
export interface OutboxRepository {
  enqueue(event: Omit<OutboxEvent, 'attempts'>): Promise<void>;
  /**
   * Reserva hasta `limit` eventos pendientes (sin procesar, sin agotar los intentos y sin
   * reserva vigente) y cuenta un intento en cada uno. Dos procesos no reciben el mismo.
   */
  claim(limit: number, now: Date, lockMs: number): Promise<OutboxEvent[]>;
  /** En una sola transacción: guarda los avisos y marca el evento como procesado. */
  complete(eventId: string, notifications: readonly Notification[], now: Date): Promise<void>;
  /**
   * Tras un fallo: reintento más tarde (la espera crece con los intentos) o, con los intentos
   * agotados, fallido para siempre.
   */
  release(eventId: string, maxAttempts: number, now: Date): Promise<'retry' | 'failed'>;
}

export const OUTBOX_REPOSITORY = Symbol('OutboxRepository');
