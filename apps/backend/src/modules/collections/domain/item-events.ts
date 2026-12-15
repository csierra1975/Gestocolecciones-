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
  /** Oculto al compartir: las vistas públicas y el portal no lo enseñan. */
  readonly hidden: boolean;
}

/** Una colección se ha hecho pública por primera vez (el portal lo anuncia). */
export interface CollectionPublished extends DomainEvent {
  readonly type: 'CollectionPublished';
  readonly collectionId: string;
  readonly ownerId: string;
}
