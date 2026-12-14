import type { DomainEvent } from '../../../shared-kernel/domain/domain-event.js';

/** Se ha añadido un ítem a una colección (estadísticas, comunidad y trabajos reaccionan). */
export interface ItemAdded extends DomainEvent {
  readonly type: 'ItemAdded';
  readonly itemId: string;
  readonly collectionId: string;
  readonly ownerId: string;
  readonly kind: string;
  readonly platformId: string | null;
  readonly catalogEntryId: string | null;
}
