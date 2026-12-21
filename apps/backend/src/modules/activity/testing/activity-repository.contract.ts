import type { ActivityRepository } from '../application/ports/activity-repository.js';
import { ActivityEntry } from '../domain/activity-entry.js';

export const ACTIVITY_ADA = '00000000-0000-7000-8000-000000000001';
export const ACTIVITY_BOB = '00000000-0000-7000-8000-000000000002';
/** Colecciones que deben existir: la primera de ADA y la segunda de BOB. */
export const ACTIVITY_COLLECTIONS = [
  '00000000-0000-7000-8000-00000000c001',
  '00000000-0000-7000-8000-00000000c002',
] as const;
const entryId = (n: number) => `00000000-0000-7000-8000-0000000e000${String(n)}`;
const itemId = (n: number) => `00000000-0000-7000-8000-0000000a000${String(n)}`;
const at = (minutes: number) => new Date(Date.UTC(2026, 5, 1, 10, minutes));

/** Contrato de ActivityRepository, para el fake y PostgreSQL. */
export function activityRepositoryContract(name: string, setup: () => Promise<ActivityRepository>) {
  describe(`ActivityRepository (${name})`, () => {
    let repo: ActivityRepository;
    const [adaCollection, bobCollection] = ACTIVITY_COLLECTIONS;

    beforeEach(async () => {
      repo = await setup();
    });

    it('guarda, actualiza y encuentra la última entrada de una persona', async () => {
      const first = ActivityEntry.itemAdded({
        id: entryId(1),
        actorId: ACTIVITY_ADA,
        collectionId: adaCollection,
        itemId: itemId(1),
        at: at(0),
      });
      await repo.insert(first);
      const bundled = first.absorbItem(itemId(2), at(5));
      expect(await repo.update(bundled)).toBe(true);
      expect((await repo.latestOfActor(ACTIVITY_ADA))?.toProps()).toEqual(bundled.toProps());
      expect(await repo.latestOfActor(ACTIVITY_BOB)).toBeNull();
    });

    it('no pierde ítems si dos altas suman a la vez a la misma entrada', async () => {
      const first = ActivityEntry.itemAdded({
        id: entryId(1),
        actorId: ACTIVITY_ADA,
        collectionId: adaCollection,
        itemId: itemId(1),
        at: at(0),
      });
      await repo.insert(first);
      expect(await repo.update(first.absorbItem(itemId(2), at(1)))).toBe(true);
      // La segunda partía de la misma lectura: ya no vale.
      expect(await repo.update(first.absorbItem(itemId(3), at(2)))).toBe(false);
      expect((await repo.latestOfActor(ACTIVITY_ADA))?.toProps().itemCount).toBe(2);
    });

    it('pagina de la más reciente a la más antigua y filtra por personas', async () => {
      const entries = [
        ActivityEntry.collectionPublished({
          id: entryId(1),
          actorId: ACTIVITY_ADA,
          collectionId: adaCollection,
          at: at(1),
        }),
        ActivityEntry.collectionPublished({
          id: entryId(2),
          actorId: ACTIVITY_BOB,
          collectionId: bobCollection,
          at: at(2),
        }),
        ActivityEntry.itemAdded({
          id: entryId(3),
          actorId: ACTIVITY_ADA,
          collectionId: adaCollection,
          itemId: itemId(1),
          at: at(3),
        }),
      ];
      for (const entry of entries) await repo.insert(entry);

      const first = await repo.page({ limit: 2 });
      expect(first.entries.map((e) => e.id)).toEqual([entryId(3), entryId(2)]);
      expect(first.next).toEqual({ value: at(2).toISOString(), id: entryId(2) });
      const second = await repo.page({ limit: 2, after: first.next ?? undefined });
      expect(second.entries.map((e) => e.id)).toEqual([entryId(1)]);
      expect(second.next).toBeNull();

      const ada = await repo.page({ actorIds: [ACTIVITY_ADA], limit: 10 });
      expect(ada.entries.map((e) => e.id)).toEqual([entryId(3), entryId(1)]);
      expect((await repo.page({ actorIds: [], limit: 10 })).entries).toEqual([]);
    });
  });
}
