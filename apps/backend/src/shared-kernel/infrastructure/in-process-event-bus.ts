import { Logger } from '@nestjs/common';
import type { DomainEventPublisher } from '../application/ports/domain-event-publisher.js';
import type { DomainEvent } from '../domain/domain-event.js';

type Handler = (event: DomainEvent) => Promise<void> | void;

/**
 * Bus de eventos en el mismo proceso (Observer). Un fallo de un oyente se registra y no
 * afecta al caso de uso que publicó. Los efectos que no pueden perderse irán por outbox.
 */
export class InProcessEventBus implements DomainEventPublisher {
  private readonly handlers = new Map<string, Handler[]>();
  private readonly logger = new Logger('DomainEvents');

  subscribe(type: string, handler: Handler): void {
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), handler]);
  }

  async publish(events: readonly DomainEvent[]): Promise<void> {
    for (const event of events) {
      for (const handler of this.handlers.get(event.type) ?? []) {
        try {
          await handler(event);
        } catch (error) {
          this.logger.error({ err: error, eventType: event.type }, 'Fallo en un oyente de evento');
        }
      }
    }
  }
}
