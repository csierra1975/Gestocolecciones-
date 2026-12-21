import { SequentialIdGenerator } from '../../../shared-kernel/testing/sequential-id-generator.js';
import { BUNDLE_WINDOW_MS, PREVIEW_ITEMS } from '../domain/activity-entry.js';
import { InMemoryActivityRepository } from '../testing/in-memory-activity-repository.js';
import type {
  ActorRef,
  CommunityLookup,
  PublicCollectionRef,
  PublicContentLookup,
  PublicItemRef,
} from './ports/activity-sources.js';
import { GetFeed, GetPortal } from './read-activity.js';
import { RecordActivity } from './record-activity.js';

const ADA = 'ada';
const BOB = 'bob';
const NOBODY = 'nobody';
const T0 = new Date('2026-06-01T10:00:00.000Z');
const later = (ms: number) => new Date(T0.getTime() + ms);

/** Mundo de pega: qué colecciones son públicas, qué ítems se ven y quién tiene perfil. */
class World implements PublicContentLookup, CommunityLookup {
  readonly publicCollections = new Map<string, PublicCollectionRef>();
  readonly visibleItems = new Map<string, PublicItemRef>();
  readonly people = new Map<string, ActorRef>();
  readonly follows = new Map<string, string[]>();

  find(query: { collectionIds: readonly string[]; itemIds: readonly string[] }) {
    return Promise.resolve({
      collections: query.collectionIds.flatMap((id) => {
        const c = this.publicCollections.get(id);
        return c ? [c] : [];
      }),
      items: query.itemIds.flatMap((id) => {
        const i = this.visibleItems.get(id);
        return i ? [i] : [];
      }),
    });
  }

  actors(userIds: readonly string[]) {
    return Promise.resolve(
      userIds.flatMap((id) => {
        const a = this.people.get(id);
        return a ? [a] : [];
      }),
    );
  }

  followeeIds(userId: string) {
    return Promise.resolve(this.follows.get(userId) ?? []);
  }

  item(id: string, collectionId: string): string {
    this.visibleItems.set(id, { id, collectionId, title: id, kind: 'game', platformId: null });
    return id;
  }
}

function setup() {
  const entries = new InMemoryActivityRepository();
  const world = new World();
  world.people.set(ADA, { userId: ADA, handle: 'ada_retro', displayName: 'Ada' });
  world.people.set(BOB, { userId: BOB, handle: 'bob', displayName: null });
  world.publicCollections.set('c-ada', { id: 'c-ada', name: 'Retro PAL' });
  world.publicCollections.set('c-bob', { id: 'c-bob', name: 'SNES' });
  return {
    entries,
    world,
    record: new RecordActivity(entries, new SequentialIdGenerator('e')),
    portal: new GetPortal(entries, world, world),
    feed: new GetFeed(entries, world, world),
  };
}

const added = (
  itemId: string,
  ownerId: string,
  collectionId: string,
  at: Date,
  hidden = false,
) => ({
  type: 'ItemAdded' as const,
  occurredAt: at,
  itemId,
  collectionId,
  ownerId,
  kind: 'game',
  platformId: null,
  catalogEntryId: null,
  hidden,
});

describe('actividad', () => {
  it('agrupa las altas seguidas en la misma colección y guarda una vista previa', async () => {
    const t = setup();
    for (let n = 0; n < PREVIEW_ITEMS + 2; n++) {
      await t.record.onItemAdded(
        added(t.world.item(`i${String(n)}`, 'c-ada'), ADA, 'c-ada', later(n * 1000)),
      );
    }
    await t.record.onItemAdded(added('oculto', ADA, 'c-ada', later(10_000), true));
    const stored = t.entries.all();
    expect(stored).toHaveLength(1);
    expect(stored[0]?.itemIds).toHaveLength(PREVIEW_ITEMS);
    expect(stored[0]?.itemCount).toBe(PREVIEW_ITEMS + 2);

    // Otra colección o pasada la ventana: entrada nueva.
    await t.record.onItemAdded(added(t.world.item('x', 'c-bob'), ADA, 'c-bob', later(20_000)));
    await t.record.onItemAdded(
      added(t.world.item('y', 'c-bob'), ADA, 'c-bob', later(20_000 + BUNDLE_WINDOW_MS + 1)),
    );
    expect(t.entries.all()).toHaveLength(3);
  });

  it('dos altas simultáneas en la misma colección suman las dos a la entrada', async () => {
    const t = setup();
    await t.record.onItemAdded(added('i0', ADA, 'c-ada', later(0)));
    // Las dos leen la entrada antes de que ninguna guarde.
    const read = t.entries.latestOfActor.bind(t.entries);
    let pending = 2;
    let release: () => void = () => undefined;
    const bothRead = new Promise<void>((resolve) => (release = resolve));
    t.entries.latestOfActor = async (actorId) => {
      const found = await read(actorId);
      if (pending > 0 && --pending === 0) release();
      await bothRead;
      return found;
    };
    await Promise.all([
      t.record.onItemAdded(added('i1', ADA, 'c-ada', later(1000))),
      t.record.onItemAdded(added('i2', ADA, 'c-ada', later(2000))),
    ]);
    const stored = t.entries.all();
    expect(stored).toHaveLength(1);
    expect(stored[0]?.itemCount).toBe(3);
  });

  it('el portal solo enseña lo público de personas con perfil y pagina', async () => {
    const t = setup();
    await t.record.onCollectionPublished({
      type: 'CollectionPublished',
      occurredAt: later(1),
      collectionId: 'c-ada',
      ownerId: ADA,
    });
    await t.record.onItemAdded(added(t.world.item('b1', 'c-bob'), BOB, 'c-bob', later(2)));
    // Colección que dejó de ser pública, ítem que ya no se ve y persona sin perfil: no salen.
    await t.record.onCollectionPublished({
      type: 'CollectionPublished',
      occurredAt: later(3),
      collectionId: 'c-privada',
      ownerId: ADA,
    });
    await t.record.onItemAdded(added('borrado', BOB, 'c-ada', later(4)));
    await t.record.onCollectionPublished({
      type: 'CollectionPublished',
      occurredAt: later(5),
      collectionId: 'c-ada',
      ownerId: NOBODY,
    });

    const first = await t.portal.execute({ limit: 1 });
    expect(first.entries.map((e) => [e.type, e.actor.handle, e.collection.name])).toEqual([
      ['item_added', 'bob', 'SNES'],
    ]);
    expect(first.entries[0]?.items.map((i) => i.id)).toEqual(['b1']);
    expect(first.next).not.toBeNull();
    const second = await t.portal.execute({ limit: 1, after: first.next ?? undefined });
    expect(second.entries.map((e) => e.type)).toEqual(['collection_published']);
    expect(second.entries[0]?.itemCount).toBe(0);
    expect(second.next).toBeNull();
  });

  it('cuando hay muchas entradas ocultas, deja de buscar tras unas vueltas', async () => {
    const t = setup();
    for (let n = 0; n < 12; n++) {
      await t.record.onCollectionPublished({
        type: 'CollectionPublished',
        occurredAt: later(n),
        collectionId: `privada-${String(n)}`,
        ownerId: ADA,
      });
    }
    const page = await t.portal.execute({ limit: 2 });
    expect(page.entries).toEqual([]);
    expect(page.next).not.toBeNull();
  });

  it('el feed solo enseña a quien sigues; sin seguidos, está vacío', async () => {
    const t = setup();
    await t.record.onItemAdded(added(t.world.item('a1', 'c-ada'), ADA, 'c-ada', later(1)));
    await t.record.onItemAdded(added(t.world.item('b1', 'c-bob'), BOB, 'c-bob', later(2)));
    expect(await t.feed.execute({ userId: NOBODY, limit: 10 })).toEqual({
      entries: [],
      next: null,
    });
    t.world.follows.set(NOBODY, [ADA]);
    const feed = await t.feed.execute({
      userId: NOBODY,
      limit: 10,
      after: { value: later(9).toISOString(), id: 'z' },
    });
    expect(feed.entries.map((e) => e.actor.handle)).toEqual(['ada_retro']);
  });
});
