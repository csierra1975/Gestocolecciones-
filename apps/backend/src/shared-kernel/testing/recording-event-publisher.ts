import type { DomainEventPublisher } from '../application/ports/domain-event-publisher.js';
import type { DomainEvent } from '../domain/domain-event.js';

/** Publicador de pega que guarda los eventos para comprobarlos en tests. */
export class RecordingEventPublisher implements DomainEventPublisher {
  readonly published: DomainEvent[] = [];

  publish(events: readonly DomainEvent[]): Promise<void> {
    this.published.push(...events);
    return Promise.resolve();
  }
}
