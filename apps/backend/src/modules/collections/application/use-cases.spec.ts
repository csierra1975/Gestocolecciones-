import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { RecordingEventPublisher } from '../../../shared-kernel/testing/recording-event-publisher.js';
import { SequentialIdGenerator } from '../../../shared-kernel/testing/sequential-id-generator.js';
import { createTypeRegistry, GetCollectionType } from '../../type-system/index.js';
import { aCollection } from '../testing/collection.builder.js';
import { InMemoryCollectionRepository } from '../testing/in-memory-collection-repository.js';
import { InMemoryItemRepository } from '../testing/in-memory-item-repository.js';
import { anItem } from '../testing/item.builder.js';
import { CreateCollection } from './create-collection.use-case.js';
import { DeleteCollection } from './delete-collection.use-case.js';
import { GetCollection } from './get-collection.use-case.js';
import { ListCollections } from './list-collections.use-case.js';
import { RenewShareLink } from './renew-share-link.use-case.js';
import { UpdateCollection } from './update-collection.use-case.js';

const ADA = '00000000-0000-7000-8000-000000000001';
const BOB = '00000000-0000-7000-8000-000000000002';

function fixture() {
  const clock = new FixedClock(new Date('2026-05-01T10:00:00.000Z'));
  const repo = new InMemoryCollectionRepository();
  const types = new GetCollectionType(createTypeRegistry());
  const events = new RecordingEventPublisher();
  const items = new InMemoryItemRepository();
  return {
    clock,
    repo,
    items,
    events,
    create: new CreateCollection(types, repo, new SequentialIdGenerator('col'), clock),
    list: new ListCollections(repo),
    get: new GetCollection(repo),
    update: new UpdateCollection(repo, clock, events),
    renew: new RenewShareLink(repo, new SequentialIdGenerator('link'), clock),
    remove: new DeleteCollection(repo, items),
  };
}

describe('casos de uso de colecciones', () => {
  it('crea una colección del usuario con la versión vigente del tipo', async () => {
    const f = fixture();
    const result = await f.create.execute({ userId: ADA, typeId: 'videogames', name: 'Retro' });
    expect(result.ok && result.value.toProps()).toMatchObject({
      ownerId: ADA,
      typeId: 'videogames',
      typeVersion: 1,
      currency: 'EUR',
    });
    expect((await f.list.execute({ userId: ADA })).length).toBe(1);
    expect(await f.list.execute({ userId: BOB })).toEqual([]);
  });

  it('respeta la moneda y la descripción elegidas', async () => {
    const f = fixture();
    const result = await f.create.execute({
      userId: ADA,
      typeId: 'videogames',
      name: 'Japón',
      description: 'Importación',
      currency: 'JPY',
    });
    expect(result.ok && [result.value.currency, result.value.description]).toEqual([
      'JPY',
      'Importación',
    ]);
  });

  it('rechaza un tipo desconocido y datos inválidos', async () => {
    const f = fixture();
    const unknown = await f.create.execute({
      userId: ADA,
      typeId: 'tipo_inexistente',
      name: 'Mesa',
    });
    expect(!unknown.ok && unknown.error.issues).toEqual([
      { path: 'typeId', code: 'unknown_collection_type' },
    ]);
    const invalid = await f.create.execute({ userId: ADA, typeId: 'videogames', name: '' });
    expect(invalid.ok).toBe(false);
  });

  it('una colección ajena no existe para el usuario', async () => {
    const f = fixture();
    const collection = aCollection().ownedBy(ADA).build();
    await f.repo.insert(collection);
    const query = { userId: BOB, collectionId: collection.id };
    const expectNotFound = (r: { ok: boolean; error?: { code: string } }) =>
      expect(r.ok ? 'ok' : r.error?.code).toBe('collection_not_found');
    expectNotFound(await f.get.execute(query));
    expectNotFound(await f.update.execute({ ...query, changes: { name: 'Mía' } }));
    expectNotFound(await f.remove.execute(query));
    expect((await f.get.execute({ userId: ADA, collectionId: collection.id })).ok).toBe(true);
  });

  it('edita con bloqueo optimista', async () => {
    const f = fixture();
    const collection = aCollection().ownedBy(ADA).build();
    await f.repo.insert(collection);
    const base = { userId: ADA, collectionId: collection.id };
    const stale = await f.update.execute({ ...base, expectedVersion: 7, changes: { name: 'X' } });
    expect(!stale.ok && stale.error.code).toBe('collection_version_conflict');
    const edited = await f.update.execute({ ...base, expectedVersion: 1, changes: { name: 'X' } });
    expect(edited.ok && [edited.value.name, edited.value.version]).toEqual(['X', 2]);
    const invalid = await f.update.execute({ ...base, changes: { currency: 'XXX1' } });
    expect(!invalid.ok && invalid.error.code).toBe('validation_failed');
  });

  it('anuncia solo la primera vez que la colección se hace pública', async () => {
    const f = fixture();
    const collection = aCollection().ownedBy(ADA).build();
    await f.repo.insert(collection);
    const base = { userId: ADA, collectionId: collection.id };
    await f.update.execute({ ...base, changes: { visibility: 'unlisted' } });
    expect(f.events.published).toEqual([]);
    await f.update.execute({ ...base, changes: { visibility: 'public' } });
    await f.update.execute({ ...base, changes: { visibility: 'private' } });
    await f.update.execute({ ...base, changes: { visibility: 'public' } });
    expect(f.events.published).toEqual([
      {
        type: 'CollectionPublished',
        occurredAt: f.clock.now(),
        collectionId: collection.id,
        ownerId: ADA,
      },
    ]);
  });

  it('detecta una edición concurrente al guardar', async () => {
    const f = fixture();
    const collection = aCollection().ownedBy(ADA).build();
    await f.repo.insert(collection);
    const ahead = collection.edit({ name: 'Antes' }, f.clock.now());
    if (!ahead.ok) throw new Error('setup');
    // Otra petición guarda entre la lectura y la escritura de esta.
    const originalFind = f.repo.findOwned.bind(f.repo);
    f.repo.findOwned = async (id, owner) => {
      const found = await originalFind(id, owner);
      await f.repo.update(ahead.value);
      return found;
    };
    const result = await f.update.execute({
      userId: ADA,
      collectionId: collection.id,
      changes: { name: 'Después' },
    });
    expect(!result.ok && result.error.code).toBe('collection_version_conflict');
  });

  it('borra una colección propia', async () => {
    const f = fixture();
    const collection = aCollection().ownedBy(ADA).build();
    await f.repo.insert(collection);
    expect((await f.remove.execute({ userId: ADA, collectionId: collection.id })).ok).toBe(true);
    expect(await f.list.execute({ userId: ADA })).toEqual([]);
  });

  it('no borra una colección con ítems reservados por un acuerdo (ADR 074)', async () => {
    const f = fixture();
    const collection = aCollection().ownedBy(ADA).build();
    await f.repo.insert(collection);
    const item = anItem().inCollection(collection.id).ownedBy(ADA).build();
    await f.items.insert(item);
    await f.items.reserve(item.id, ADA, '00000000-0000-7000-8000-00000000a001', new Date());
    const result = await f.remove.execute({ userId: ADA, collectionId: collection.id });
    expect(!result.ok && result.error.code).toBe('collection_has_locked_items');
    expect(await f.list.execute({ userId: ADA })).toHaveLength(1);
  });

  it('cambia el enlace secreto solo a su dueña y con la versión vigente', async () => {
    const f = fixture();
    const created = await f.create.execute({ userId: ADA, typeId: 'videogames', name: 'Retro' });
    if (!created.ok) throw new Error('setup');
    const collectionId = created.value.id;

    const foreign = await f.renew.execute({ userId: BOB, collectionId });
    expect(!foreign.ok && foreign.error.code).toBe('collection_not_found');
    const stale = await f.renew.execute({ userId: ADA, collectionId, expectedVersion: 9 });
    expect(!stale.ok && stale.error.code).toBe('collection_version_conflict');

    const renewed = await f.renew.execute({ userId: ADA, collectionId, expectedVersion: 1 });
    expect(renewed.ok && renewed.value.shareId).not.toBe(created.value.shareId);
    expect(renewed.ok && renewed.value.version).toBe(2);

    await f.update.execute({ userId: ADA, collectionId, changes: { visibility: 'public' } });
    const open = await f.renew.execute({ userId: ADA, collectionId });
    expect(!open.ok && open.error.code).toBe('collection_is_public');
  });
});
