import { Logger } from '@nestjs/common';
import type { DomainEventPublisher } from '../application/ports/domain-event-publisher.js';
import type { DomainEvent } from '../domain/domain-event.js';
import { appMeter, inSpan, recordSpanError } from './telemetry/telemetry.js';

type Handler = (event: DomainEvent) => Promise<void> | void;

/**
 * Bus de eventos en el mismo proceso (Observer). Un fallo de un oyente se registra y no
 * afecta al caso de uso que publicó. Los efectos que no pueden perderse irán por outbox.
 *
 * Cada evento cuenta en `gesto.domain_events`: así toda acción de negocio nueva tiene métrica
 * sin que el dominio sepa de telemetría. Los oyentes corren dentro de un span del evento.
 */
export class InProcessEventBus implements DomainEventPublisher {
  private readonly handlers = new Map<string, Handler[]>();
  private readonly logger = new Logger('DomainEvents');
  private readonly published = appMeter().createCounter('gesto.domain_events', {
    description: 'Eventos de dominio publicados (ítems añadidos, comentarios, acuerdos...)',
  });
  private readonly failures = appMeter().createCounter('gesto.domain_event.handler_failures', {
    description: 'Oyentes de eventos de dominio que han fallado',
  });

  subscribe(type: string, handler: Handler): void {
    // Serie a cero desde el arranque: si no, Prometheus no ve el incremento del primer evento.
    this.published.add(0, { 'event.type': type });
    this.handlers.set(type, [...(this.handlers.get(type) ?? []), handler]);
  }

  async publish(events: readonly DomainEvent[]): Promise<void> {
    for (const event of events) {
      this.published.add(1, { 'event.type': event.type });
      const handlers = this.handlers.get(event.type) ?? [];
      if (handlers.length > 0) await this.dispatch(event, handlers);
    }
  }

  private dispatch(event: DomainEvent, handlers: readonly Handler[]): Promise<void> {
    const attributes = { 'event.type': event.type };
    return inSpan(`domain_event ${event.type}`, attributes, async (span) => {
      for (const handler of handlers) {
        try {
          await handler(event);
        } catch (error) {
          recordSpanError(span, error);
          this.failures.add(1, attributes);
          this.logger.error({ err: error, eventType: event.type }, 'Fallo en un oyente de evento');
        }
      }
    });
  }
}
