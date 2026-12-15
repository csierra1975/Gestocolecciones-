import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import type { CollectionPublished, ItemAdded } from '../../collections/index.js';
import { ActivityEntry } from '../domain/activity-entry.js';
import type { ActivityRepository } from './ports/activity-repository.js';

/** Alimenta la proyección con los eventos de collections (ADR 037). */
export class RecordActivity {
  constructor(
    private readonly entries: ActivityRepository,
    private readonly ids: IdGenerator,
  ) {}

  async onItemAdded(event: ItemAdded): Promise<void> {
    // Un ítem nacido oculto no se anuncia nunca.
    if (event.hidden) return;
    const latest = await this.entries.latestOfActor(event.ownerId);
    if (latest?.canAbsorbItem(event.collectionId, event.occurredAt)) {
      await this.entries.update(latest.absorbItem(event.itemId, event.occurredAt));
      return;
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
