import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import type { DomainEvent } from '../../../shared-kernel/domain/domain-event.js';
import { MAX_OUTBOX_ATTEMPTS, OUTBOX_LOCK_MS } from '../domain/outbox-event.js';
import { NOTIFIABLE_EVENT_TYPES, notificationsFor } from './notification-rules.js';
import type { NotificationHub } from './ports/notification-hub.js';
import type { NotificationRepository } from './ports/notification-repository.js';
import type { OutboxRepository } from './ports/outbox-repository.js';
import type { OutboxScheduler } from './ports/outbox-scheduler.js';

const BATCH = 20;

/** Guarda en el outbox los eventos que producen avisos y pide procesarlos. */
export class EnqueueEvent {
  constructor(
    private readonly outbox: OutboxRepository,
    private readonly ids: IdGenerator,
    private readonly scheduler: OutboxScheduler,
  ) {}

  async execute(event: DomainEvent): Promise<void> {
    if (!(NOTIFIABLE_EVENT_TYPES as readonly string[]).includes(event.type)) {
      return;
    }
    await this.outbox.enqueue({
      id: this.ids.next(),
      type: event.type,
      // Las fechas pasan a ISO: el outbox guarda JSON.
      payload: JSON.parse(JSON.stringify(event)) as unknown,
      createdAt: event.occurredAt,
    });
    this.scheduler.kick();
  }
}

export interface DrainResult {
  readonly delivered: number;
  readonly failed: number;
}

/**
 * Convierte los eventos pendientes del outbox en avisos. Cada evento se completa en una
 * transacción (avisos + marca de procesado), así que un reintento nunca duplica. Si falla,
 * se reintenta hasta agotar los intentos y entonces queda como fallido (ADR 041).
 */
export class DispatchOutbox {
  constructor(
    private readonly outbox: OutboxRepository,
    private readonly notifications: NotificationRepository,
    private readonly hub: NotificationHub,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly report: (message: string) => void = () => undefined,
  ) {}

  async drain(): Promise<DrainResult> {
    let delivered = 0;
    let failed = 0;
    for (;;) {
      const batch = await this.outbox.claim(BATCH, this.clock.now(), OUTBOX_LOCK_MS);
      if (batch.length === 0) {
        return { delivered, failed };
      }
      for (const event of batch) {
        try {
          const created = notificationsFor(event, () => this.ids.next());
          await this.outbox.complete(event.id, created, this.clock.now());
          for (const notification of created) {
            const unread = await this.notifications.unreadCount(notification.recipientId);
            this.hub.publish(notification, unread);
          }
          delivered += 1;
        } catch {
          const outcome = await this.outbox.release(
            event.id,
            MAX_OUTBOX_ATTEMPTS,
            this.clock.now(),
          );
          if (outcome === 'failed') {
            failed += 1;
            this.report(`Evento de outbox ${event.id} (${event.type}) agotó sus intentos`);
          }
        }
      }
    }
  }
}
