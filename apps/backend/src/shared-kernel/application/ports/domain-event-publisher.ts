import type { DomainEvent } from '../../domain/domain-event.js';

/** Publica eventos de dominio tras persistir el cambio que los produjo. */
export interface DomainEventPublisher {
  publish(events: readonly DomainEvent[]): Promise<void>;
}

export const DOMAIN_EVENT_PUBLISHER = Symbol('DomainEventPublisher');
