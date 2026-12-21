import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { RecordingEventPublisher } from '../../../shared-kernel/testing/recording-event-publisher.js';
import { SequentialIdGenerator } from '../../../shared-kernel/testing/sequential-id-generator.js';
import { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok } from '../../../shared-kernel/domain/result.js';
import {
  createAttributesValidator,
  createTypeRegistry,
  ValidateFieldValues,
  ValidateItemAttributes,
} from '../../type-system/index.js';
import { aCollection } from '../testing/collection.builder.js';
import { InMemoryCollectionRepository } from '../testing/in-memory-collection-repository.js';
import { InMemoryItemRepository } from '../testing/in-memory-item-repository.js';
import { anItem, PS2_ID } from '../testing/item.builder.js';
import { ItemContextResolver } from './item-context-resolver.js';
import {
  CopyItemToCollection,
  FindTradableItem,
  ReleaseTradedItem,
} from './trade-items.use-cases.js';

const ADA = '00000000-0000-7000-8000-000000000001';
const BOB = '00000000-0000-7000-8000-000000000002';
const ADA_COLLECTION = '00000000-0000-7000-8000-00000000c001';
const BOB_COLLECTION = '00000000-0000-7000-8000-00000000c002';
const ITEM = '00000000-0000-7000-8000-0000000a0001';

async function fixture() {
  const collections = new InMemoryCollectionRepository();
  await collections.insert(aCollection().withId(ADA_COLLECTION).ownedBy(ADA).build());
  await collections.insert(aCollection().withId(BOB_COLLECTION).ownedBy(BOB).build());
  const items = new InMemoryItemRepository();
  await items.insert(
    anItem()
      .withId(ITEM)
      .inCollection(ADA_COLLECTION)
      .ownedBy(ADA)
      .titled('Chrono Trigger')
      .build(),
  );
  const clock = new FixedClock(new Date('2026-05-01T10:00:00.000Z'));
  const contexts = new ItemContextResolver(
    new ValidateItemAttributes(createTypeRegistry(), createAttributesValidator()),
    new ValidateFieldValues(createAttributesValidator()),
    {
      execute: ({ platformId }) =>
        Promise.resolve(
          platformId === PS2_ID ? ok({ id: platformId }) : err(new NotFoundError('platform')),
        ),
    },
  );
  const events = new RecordingEventPublisher();
  return {
    items,
    events,
    find: new FindTradableItem(collections, items),
    copy: new CopyItemToCollection(
      collections,
      items,
      contexts,
      new SequentialIdGenerator('copy'),
      clock,
      events,
    ),
    release: new ReleaseTradedItem(items, clock),
  };
}

describe('ítems de un intercambio', () => {
  it('encuentra un ítem en propiedad con su dueño y la visibilidad de su colección', async () => {
    const f = await fixture();
    const found = await f.find.execute({ itemId: ITEM });
    expect(found.ok && found.value).toMatchObject({
      id: ITEM,
      ownerId: ADA,
      title: 'Chrono Trigger',
      hidden: false,
    });
  });

  it('no encuentra un ítem inexistente ni uno que ya no está en propiedad', async () => {
    const f = await fixture();
    expect((await f.find.execute({ itemId: 'nope' })).ok).toBe(false);
    await f.release.execute({ itemId: ITEM, ownerId: ADA });
    expect((await f.find.execute({ itemId: ITEM })).ok).toBe(false);
  });

  it('no encuentra ni entrega un ítem reservado por un acuerdo (ADR 072)', async () => {
    const f = await fixture();
    await f.items.reserve(ITEM, ADA, '00000000-0000-7000-8000-00000000a001', new Date());
    expect((await f.find.execute({ itemId: ITEM })).ok).toBe(false);
    expect((await f.release.execute({ itemId: ITEM, ownerId: ADA })).ok).toBe(false);
  });

  it('copia el ítem a otra persona, limpio de datos privados, y publica el alta', async () => {
    const f = await fixture();
    const copied = await f.copy.execute({
      sourceItemId: ITEM,
      targetUserId: BOB,
      targetCollectionId: BOB_COLLECTION,
    });
    expect(copied.ok && copied.value.toProps()).toMatchObject({
      ownerId: BOB,
      collectionId: BOB_COLLECTION,
      title: 'Chrono Trigger',
      status: 'owned',
      quantity: 1,
      purchasePrice: null,
      purchasePlace: null,
      hidden: false,
    });
    expect(f.events.published.map((e) => e.type)).toEqual(['ItemAdded']);
  });

  it('no copia a una colección que no es de quien recibe', async () => {
    const f = await fixture();
    const copied = await f.copy.execute({
      sourceItemId: ITEM,
      targetUserId: BOB,
      targetCollectionId: ADA_COLLECTION,
    });
    expect(!copied.ok && copied.error.code).toBe('collection_not_found');
  });

  it('entrega el ítem: pasa a vendido y solo si sigue siendo de quien lo da', async () => {
    const f = await fixture();
    const wrongOwner = await f.release.execute({ itemId: ITEM, ownerId: BOB });
    expect(wrongOwner.ok).toBe(false);
    const released = await f.release.execute({ itemId: ITEM, ownerId: ADA });
    expect(released.ok).toBe(true);
    expect((await f.items.findById(ITEM))?.toProps()).toMatchObject({ status: 'sold', version: 2 });
    expect((await f.release.execute({ itemId: ITEM, ownerId: ADA })).ok).toBe(false);
  });
});
