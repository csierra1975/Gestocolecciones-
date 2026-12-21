import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import type { CollectionPublished, ItemAdded } from '../../collections/index.js';
import { ActivityEntry } from '../domain/activity-entry.js';
import type { ActivityRepository } from './ports/activity-repository.js';

/** Intentos de sumar un ítem a la última entrada antes de abrir una nueva. */
const MAX_ABSORB_ATTEMPTS = 3;

/** Alimenta la proyección con los eventos de collections (ADR 037). */
export class RecordActivity {
  constructor(
    private readonly entries: ActivityRepository,
    private readonly ids: IdGenerator,
  ) {}

  async onItemAdded(event: ItemAdded): Promise<void> {
    // Un ítem nacido oculto no se anuncia nunca.
    if (event.hidden) return;
    // Altas simultáneas (una importación, dos pestañas) pueden querer sumar a la misma entrada:
    // si otra se adelanta se vuelve a leer, para no perder ítems del recuento.
    for (let attempt = 0; attempt < MAX_ABSORB_ATTEMPTS; attempt++) {
      const latest = await this.entries.latestOfActor(event.ownerId);
      if (!latest?.canAbsorbItem(event.collectionId, event.occurredAt)) break;
      if (await this.entries.update(latest.absorbItem(event.itemId, event.occurredAt))) return;
    }
    await this.entries.insert(
      ActivityEntry.itemAdded({
        id: this.ids.next(),
        actorId: event.ownerId,
        collectionId: event.collectionId,
        itemId: event.itemId,
        at: event.occurredAt,
      }),
    );
  }

  async onCollectionPublished(event: CollectionPublished): Promise<void> {
    await this.entries.insert(
      ActivityEntry.collectionPublished({
        id: this.ids.next(),
        actorId: event.ownerId,
        collectionId: event.collectionId,
        at: event.occurredAt,
      }),
    );
  }
}
