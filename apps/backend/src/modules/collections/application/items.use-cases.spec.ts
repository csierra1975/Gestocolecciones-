import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { RecordingEventPublisher } from '../../../shared-kernel/testing/recording-event-publisher.js';
import { SequentialIdGenerator } from '../../../shared-kernel/testing/sequential-id-generator.js';
import { NotFoundError, ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok } from '../../../shared-kernel/domain/result.js';
import {
  createAttributesValidator,
  createTypeRegistry,
  ValidateFieldValues,
  ValidateItemAttributes,
} from '../../type-system/index.js';
import { aCollection } from '../testing/collection.builder.js';
import { FakeCatalogLinker } from '../testing/fake-catalog-linker.js';
import { InMemoryCollectionRepository } from '../testing/in-memory-collection-repository.js';
import { InMemoryItemRepository } from '../testing/in-memory-item-repository.js';
import { AddItem } from './add-item.use-case.js';
import { DeleteItem } from './delete-item.use-case.js';
import { GetItem } from './get-item.use-case.js';
import { ItemContextResolver, type PlatformLookup } from './item-context-resolver.js';
import { UpdateItem } from './update-item.use-case.js';

const ADA = '00000000-0000-7000-8000-000000000001';
const BOB = '00000000-0000-7000-8000-000000000002';
const COLLECTION = '00000000-0000-7000-8000-00000000c001';
const PS2 = { id: '01940000-0000-7000-8000-000000000202' };
const SWITCH = { id: '01940000-0000-7000-8000-000000000307' };

const HOURS = 'cf_hours001';
const STATE = 'cf_state001';
const CUSTOM_FIELDS = [
  {
    key: HOURS,
    label: 'Horas',
    dataType: 'number' as const,
    required: false,
    public: true,
    constraints: { min: 0, integer: true },
  },
  {
    key: STATE,
    label: 'Estado de juego',
    dataType: 'select' as const,
    required: false,
    public: true,
    options: [{ value: 'o_done0001', label: 'Terminado' }],
  },
];

/** Catálogo de pega con PS2 y Switch. */
const platforms: PlatformLookup = {
  execute: ({ platformId }) =>
    Promise.resolve(
      [PS2, SWITCH].some((p) => p.id === platformId)
        ? ok({ id: platformId })
        : err(new NotFoundError('platform_not_found')),
    ),
};

async function fixture() {
  const clock = new FixedClock(new Date('2026-05-01T10:00:00.000Z'));
  const collections = new InMemoryCollectionRepository();
  await collections.insert(
    aCollection().withId(COLLECTION).ownedBy(ADA).withCustomFields(CUSTOM_FIELDS).build(),
  );
  const items = new InMemoryItemRepository();
  const events = new RecordingEventPublisher();
  const catalog = new FakeCatalogLinker();
  const contexts = new ItemContextResolver(
    new ValidateItemAttributes(createTypeRegistry(), createAttributesValidator()),
    new ValidateFieldValues(createAttributesValidator()),
    platforms,
  );
  return {
    clock,
    collections,
    items,
    events,
    add: new AddItem(
      collections,
      items,
      contexts,
      new SequentialIdGenerator('item'),
      clock,
      events,
      catalog,
    ),
    catalog,
    get: new GetItem(items),
    update: new UpdateItem(collections, items, contexts, clock),
    remove: new DeleteItem(items),
  };
}

const game = {
  kind: 'game',
  details: { title: 'Final Fantasy X', attributes: { platform: PS2.id, format: 'physical' } },
};

describe('casos de uso de ítems', () => {
  it('en el alta asistida enlaza el ítem con la ficha del catálogo y guarda el origen', async () => {
    const f = await fixture();
    const result = await f.add.execute({
      userId: ADA,
      collectionId: COLLECTION,
      ...game,
      metadata: { provider: 'igdb', externalId: '1972' },
    });

    expect(result.ok && result.value.toProps()).toMatchObject({
      catalogEntryId: '01940000-0000-7000-8000-00000000e001',
      source: 'igdb',
    });
    expect(f.catalog.requests).toEqual([
      { provider: 'igdb', externalId: '1972', typeId: 'videogames', kind: 'game' },
    ]);
  });

  it('rechaza un proveedor desconocido sin consultar el catálogo', async () => {
    const f = await fixture();
    const result = await f.add.execute({
      userId: ADA,
      collectionId: COLLECTION,
      ...game,
      metadata: { provider: 'manual', externalId: '1' },
    });

    expect(result.ok ? null : result.error.code).toBe('validation_failed');
    expect(f.catalog.requests).toEqual([]);
  });

  it('no da de alta el ítem si el juego no existe o el proveedor está caído', async () => {
    const f = await fixture();
    const missing = await f.add.execute({
      userId: ADA,
      collectionId: COLLECTION,
      ...game,
      metadata: { provider: 'igdb', externalId: '424242' },
    });
    f.catalog.failing = true;
    const down = await f.add.execute({
      userId: ADA,
      collectionId: COLLECTION,
      ...game,
      metadata: { provider: 'igdb', externalId: '1972' },
    });

    expect(missing.ok ? null : missing.error.code).toBe('game_not_found');
    expect(down.ok ? null : down.error.code).toBe('external_service_unavailable');
    expect(f.items.all()).toHaveLength(0);
  });

  it('da de alta un ítem manual, promueve la plataforma y publica ItemAdded', async () => {
    const f = await fixture();
    const result = await f.add.execute({ userId: ADA, collectionId: COLLECTION, ...game });
    expect(result.ok && result.value.toProps()).toMatchObject({
      ownerId: ADA,
      collectionId: COLLECTION,
      platformId: PS2.id,
      source: 'manual',
    });
    expect(f.events.published.map((e) => e.type)).toEqual(['ItemAdded']);
    expect(f.items.all()).toHaveLength(1);
  });

  it('no permite añadir a una colección ajena', async () => {
    const f = await fixture();
    const result = await f.add.execute({ userId: BOB, collectionId: COLLECTION, ...game });
    expect(!result.ok && result.error.code).toBe('collection_not_found');
    expect(f.items.all()).toEqual([]);
    expect(f.events.published).toEqual([]);
  });

  it('valida clase, atributos, plataforma y estado de conservación', async () => {
    const f = await fixture();
    const add = (kind: string, details: object) =>
      f.add.execute({
        userId: ADA,
        collectionId: COLLECTION,
        kind,
        details: { ...game.details, ...details },
      });
    const paths = async (kind: string, details: object) => {
      const r = await add(kind, details);
      return r.ok
        ? []
        : 'issues' in r.error
          ? r.error.issues.map((i) => `${i.path}:${i.code}`)
          : [];
    };
    expect(await paths('book', {})).toEqual(['kind:unknown_item_kind']);
    expect(await paths('game', { attributes: { format: 'cloud' } })).toEqual([
      'attributes.platform:required',
      'attributes.format:invalid_value',
    ]);
    expect(
      await paths('game', {
        attributes: { platform: '01940000-0000-7000-8000-0000000fffff', format: 'digital' },
      }),
    ).toEqual(['attributes.platform:unknown_platform']);
    expect(
      await paths('game', {
        condition: { grade: 'good', components: [{ component: 'controllers', grade: 'good' }] },
      }),
    ).toEqual(['condition.components.0.component:invalid_value']);
    expect(
      await paths('hardware', {
        attributes: { platform: PS2.id },
        condition: { grade: 'good', components: [{ component: 'controllers', grade: 'good' }] },
      }),
    ).toEqual([]);
  });

  it('edita con merge patch, también dentro de attributes', async () => {
    const f = await fixture();
    const added = await f.add.execute({
      userId: ADA,
      collectionId: COLLECTION,
      kind: 'game',
      details: {
        ...game.details,
        description: 'Con manual',
        purchasePrice: { amountMinor: 1500, currency: 'EUR' },
        attributes: { ...game.details.attributes, region: 'pal', edition: 'Platinum' },
      },
    });
    if (!added.ok) throw new Error('setup');
    const query = { userId: ADA, collectionId: COLLECTION, itemId: added.value.id };
    const result = await f.update.execute({
      ...query,
      expectedVersion: 1,
      patch: {
        title: 'FFX',
        description: null,
        attributes: { platform: SWITCH.id, edition: null },
      },
    });
    expect(result.ok && result.value.toProps()).toMatchObject({
      title: 'FFX',
      description: null,
      platformId: SWITCH.id,
      attributes: { platform: SWITCH.id, format: 'physical', region: 'pal' },
      version: 2,
    });
    expect(result.ok && result.value.toProps().purchasePrice?.amountMinor).toBe(1500);
    const stale = await f.update.execute({ ...query, expectedVersion: 1, patch: { title: 'X' } });
    expect(!stale.ok && stale.error.code).toBe('item_version_conflict');
    const invalid = await f.update.execute({ ...query, patch: { attributes: { format: null } } });
    expect(!invalid.ok && invalid.error.code).toBe('validation_failed');
  });

  it('un ítem reservado por un acuerdo se edita, pero no cambia de estado ni se borra', async () => {
    const f = await fixture();
    const added = await f.add.execute({ userId: ADA, collectionId: COLLECTION, ...game });
    if (!added.ok) throw new Error('setup');
    const query = { userId: ADA, collectionId: COLLECTION, itemId: added.value.id };
    await f.items.reserve(added.value.id, ADA, '00000000-0000-7000-8000-00000000a001', new Date());
    const status = await f.update.execute({ ...query, patch: { status: 'sold' } });
    expect(!status.ok && status.error.code).toBe('item_locked');
    const same = await f.update.execute({ ...query, patch: { status: 'owned', title: 'FFX' } });
    expect(same.ok && same.value.toProps().lockedBy).toBe('00000000-0000-7000-8000-00000000a001');
    const removed = await f.remove.execute(query);
    expect(!removed.ok && removed.error.code).toBe('item_locked');
  });

  it('un ítem ajeno no existe para otro usuario', async () => {
    const f = await fixture();
    const added = await f.add.execute({ userId: ADA, collectionId: COLLECTION, ...game });
    if (!added.ok) throw new Error('setup');
    const query = { userId: BOB, collectionId: COLLECTION, itemId: added.value.id };
    expect((await f.get.execute(query)).ok).toBe(false);
    const update = await f.update.execute({ ...query, patch: { title: 'Mío' } });
    expect(!update.ok && update.error.code).toBe('collection_not_found');
    expect((await f.remove.execute(query)).ok).toBe(false);
    const own = { ...query, userId: ADA };
    expect((await f.get.execute(own)).ok).toBe(true);
    expect((await f.remove.execute(own)).ok).toBe(true);
    const missing = await f.update.execute({ ...own, patch: { title: 'X' } });
    expect(!missing.ok && missing.error.code).toBe('item_not_found');
  });

  it('valida y guarda los campos personalizados de la colección', async () => {
    const f = await fixture();
    const invalid = await f.add.execute({
      userId: ADA,
      collectionId: COLLECTION,
      kind: game.kind,
      details: { ...game.details, customValues: { [HOURS]: -3, cf_otro0001: 'x' } },
    });
    const valid = await f.add.execute({
      userId: ADA,
      collectionId: COLLECTION,
      kind: game.kind,
      details: { ...game.details, customValues: { [HOURS]: 40, [STATE]: 'o_done0001' } },
    });

    const issues =
      !invalid.ok && invalid.error instanceof ValidationError ? invalid.error.issues : [];
    expect(issues.map((i) => i.path).sort()).toEqual([
      `customValues.${HOURS}`,
      'customValues.cf_otro0001',
    ]);
    expect(valid.ok && valid.value.toProps().customValues).toEqual({
      [HOURS]: 40,
      [STATE]: 'o_done0001',
    });
  });

  it('al editar aplica merge patch a los personalizados y descarta campos quitados', async () => {
    const f = await fixture();
    const added = await f.add.execute({
      userId: ADA,
      collectionId: COLLECTION,
      kind: game.kind,
      details: { ...game.details, customValues: { [HOURS]: 40, [STATE]: 'o_done0001' } },
    });
    if (!added.ok) throw new Error('fixture');
    const collection = await f.collections.findOwned(COLLECTION, ADA);
    if (!collection) throw new Error('fixture');
    // La persona quita el campo de horas de la colección.
    await f.collections.update(
      collection.withCustomFields(
        CUSTOM_FIELDS.filter((field) => field.key !== HOURS),
        f.clock.now(),
      ),
    );

    const edited = await f.update.execute({
      userId: ADA,
      collectionId: COLLECTION,
      itemId: added.value.id,
      patch: { customValues: { [STATE]: null } },
    });

    expect(edited.ok && edited.value.toProps().customValues).toEqual({});
  });
});
