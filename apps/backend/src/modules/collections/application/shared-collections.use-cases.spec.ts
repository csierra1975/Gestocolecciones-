import { TypeRegistry, createTypeRegistry, GetCollectionType } from '../../type-system/index.js';
import { aCollection } from '../testing/collection.builder.js';
import { InMemoryCollectionRepository } from '../testing/in-memory-collection-repository.js';
import { InMemoryItemRepository } from '../testing/in-memory-item-repository.js';
import { anItem, PS2_ID } from '../testing/item.builder.js';
import {
  GetSharedCollection,
  GetSharedItem,
  ListPublicCollections,
  ListSharedItems,
} from './shared-collections.use-cases.js';

const ADA = '00000000-0000-7000-8000-000000000001';
const SHARED = '00000000-0000-7000-8000-00000000c001';
const PRIVATE = '00000000-0000-7000-8000-00000000c002';
const PUBLISHED = new Date('2026-03-01T00:00:00.000Z');
const byDate = { field: 'createdAt', direction: 'desc' } as const;
const item = (n: number) => `00000000-0000-7000-8000-0000000a000${String(n)}`;

async function fixture(types = new GetCollectionType(createTypeRegistry())) {
  const collections = new InMemoryCollectionRepository();
  await collections.insert(
    aCollection().withId(SHARED).ownedBy(ADA).withVisibility('public', PUBLISHED).build(),
  );
  await collections.insert(aCollection().withId(PRIVATE).ownedBy(ADA).build());
  const items = new InMemoryItemRepository();
  const seed = [
    anItem().withId(item(1)).inCollection(SHARED),
    anItem().withId(item(2)).inCollection(SHARED).with({ hidden: true }),
    anItem().withId(item(3)).inCollection(PRIVATE),
  ];
  for (const s of seed) {
    await items.insert(
      s
        .ownedBy(ADA)
        .with({ attributes: { platform: PS2_ID, format: 'physical', serialCode: 'SLES-1' } })
        .build(),
    );
  }
  return {
    getCollection: new GetSharedCollection(collections, items),
    listPublic: new ListPublicCollections(collections, items),
    listItems: new ListSharedItems(collections, items, types),
    getItem: new GetSharedItem(collections, items, types),
  };
}

describe('Lecturas públicas de colecciones', () => {
  it('una colección compartida cuenta solo los ítems no ocultos; una privada da 404', async () => {
    const { getCollection } = await fixture();
    const shared = await getCollection.execute({ collectionId: SHARED });
    expect(shared.ok && shared.value.itemCount).toBe(1);
    const hidden = await getCollection.execute({ collectionId: PRIVATE });
    expect(!hidden.ok && hidden.error.code).toBe('collection_not_found');
  });

  it('lista las colecciones públicas con sus contadores', async () => {
    const { listPublic } = await fixture();
    const found = await listPublic.execute({ ownerId: ADA });
    expect(found.map((c) => [c.collection.id, c.itemCount])).toEqual([[SHARED, 1]]);
  });

  it('pagina los ítems no ocultos sin los campos privados del tipo', async () => {
    const { listItems } = await fixture();
    const page = await listItems.execute({ collectionId: SHARED, sort: byDate, limit: 10 });
    if (!page.ok) throw new Error('esperaba una página');
    expect(page.value.items.map((i) => i.id)).toEqual([item(1)]);
    expect(page.value.items[0]?.attributes).toEqual({ platform: PS2_ID, format: 'physical' });
    expect(page.value.next).toBeNull();

    const after = await listItems.execute({
      collectionId: SHARED,
      sort: byDate,
      limit: 10,
      after: { value: '2030-01-01T00:00:00.000Z', id: item(9) },
    });
    expect(after.ok && after.value.items.length).toBe(1);
    const missing = await listItems.execute({ collectionId: PRIVATE, sort: byDate, limit: 10 });
    expect(missing.ok).toBe(false);
  });

  it('un ítem oculto, de otra colección o de una privada da 404', async () => {
    const { getItem } = await fixture();
    const shown = await getItem.execute({ collectionId: SHARED, itemId: item(1) });
    expect(shown.ok && shown.value.title).toBe('Final Fantasy X');
    const hidden = await getItem.execute({ collectionId: SHARED, itemId: item(2) });
    expect(!hidden.ok && hidden.error.code).toBe('item_not_found');
    const priv = await getItem.execute({ collectionId: PRIVATE, itemId: item(3) });
    expect(!priv.ok && priv.error.code).toBe('collection_not_found');
  });

  it('si el tipo no se encuentra no enseña ningún campo específico', async () => {
    const { getItem } = await fixture(new GetCollectionType(new TypeRegistry()));
    const shown = await getItem.execute({ collectionId: SHARED, itemId: item(1) });
    expect(shown.ok && shown.value.attributes).toEqual({});
  });
});
