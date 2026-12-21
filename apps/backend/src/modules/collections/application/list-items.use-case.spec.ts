import { createTypeRegistry, GetCollectionType } from '../../type-system/index.js';
import { aCollection } from '../testing/collection.builder.js';
import { InMemoryCollectionRepository } from '../testing/in-memory-collection-repository.js';
import { InMemoryItemRepository } from '../testing/in-memory-item-repository.js';
import { anItem, PS2_ID } from '../testing/item.builder.js';
import type { ItemFilters } from './item-filters.js';
import { ListItems } from './list-items.use-case.js';

const ADA = '00000000-0000-7000-8000-000000000001';
const BOB = '00000000-0000-7000-8000-000000000002';
const COLLECTION = '00000000-0000-7000-8000-00000000c001';
const sort = { field: 'createdAt', direction: 'desc' } as const;

async function fixture() {
  const collections = new InMemoryCollectionRepository();
  await collections.insert(
    aCollection()
      .withId(COLLECTION)
      .ownedBy(ADA)
      .withCustomFields([
        { key: 'cf_hours001', label: 'Horas', dataType: 'number', required: false, public: true },
        {
          key: 'cf_shelf001',
          label: 'Balda',
          dataType: 'multiselect',
          required: false,
          public: true,
          options: [
            { value: 'o_top00001', label: 'Arriba' },
            { value: 'o_down0001', label: 'Abajo' },
          ],
        },
        { key: 'cf_value001', label: 'Valor', dataType: 'money', required: false, public: false },
      ])
      .build(),
  );
  const items = new InMemoryItemRepository();
  const day = (n: number) => new Date(Date.UTC(2026, 0, n));
  await items.insert(
    anItem()
      .withId('00000000-0000-7000-8000-0000000a0001')
      .inCollection(COLLECTION)
      .ownedBy(ADA)
      .with({
        createdAt: day(1),
        attributes: { platform: PS2_ID, format: 'physical', hasManual: true, languages: ['es'] },
        customValues: { cf_hours001: 40, cf_shelf001: ['o_top00001', 'o_down0001'] },
      })
      .build(),
  );
  await items.insert(
    anItem()
      .withId('00000000-0000-7000-8000-0000000a0002')
      .inCollection(COLLECTION)
      .ownedBy(ADA)
      .titled('Ico')
      .with({
        createdAt: day(2),
        status: 'sold',
        attributes: { platform: PS2_ID, format: 'digital' },
        customValues: { cf_hours001: 12, cf_shelf001: ['o_down0001'] },
      })
      .build(),
  );
  const list = new ListItems(collections, new GetCollectionType(createTypeRegistry()), items);
  const run = (filters: ItemFilters, userId = ADA) =>
    list.execute({ userId, collectionId: COLLECTION, filters, sort, limit: 50 });
  const titles = async (filters: ItemFilters) => {
    const result = await run(filters);
    return result.ok ? result.value.items.map((i) => i.toProps().title) : result.error.code;
  };
  const issues = async (filters: ItemFilters) => {
    const result = await run(filters);
    return !result.ok && 'issues' in result.error
      ? result.error.issues.map((i) => `${i.path}:${i.code}`)
      : [];
  };
  return { run, titles, issues };
}

describe('ListItems', () => {
  it('lista los ítems de una colección propia; la ajena no existe', async () => {
    const f = await fixture();
    expect(await f.titles({})).toEqual(['Ico', 'Final Fantasy X']);
    const other = await f.run({}, BOB);
    expect(!other.ok && other.error.code).toBe('collection_not_found');
  });

  it('interpreta los filtros de atributos según el tipo de dato del campo', async () => {
    const f = await fixture();
    expect(await f.titles({ attributes: { format: 'digital' } })).toEqual(['Ico']);
    expect(await f.titles({ attributes: { hasManual: 'true' } })).toEqual(['Final Fantasy X']);
    expect(await f.titles({ attributes: { languages: 'es' } })).toEqual(['Final Fantasy X']);
    expect(await f.titles({ kind: 'game', status: 'sold', q: 'ico' })).toEqual(['Ico']);
    expect(await f.titles({ platformId: PS2_ID, q: '   ' })).toHaveLength(2);
  });

  it('rechaza claves que no son del esquema y valores imposibles', async () => {
    const f = await fixture();
    expect(
      await f.issues({
        kind: 'book',
        status: 'stolen',
        q: 'x'.repeat(101),
        attributes: { 'price; drop table items': 'x', hasManual: 'yes', format: 'cloud' },
      }),
    ).toEqual([
      'kind:unknown_item_kind',
      'status:invalid_value',
      'q:too_long',
      'attr.price; drop table items:unknown_field',
      'attr.hasManual:invalid_value',
      'attr.format:invalid_value',
    ]);
    const many = Object.fromEntries(Array.from({ length: 11 }, (_, i) => [`k${String(i)}`, 'x']));
    expect(await f.issues({ attributes: many })).toContain('attr:too_many_filters');
  });

  it('una clave de otra clase no vale si se filtra por clase', async () => {
    const f = await fixture();
    expect(await f.issues({ kind: 'game', attributes: { modded: 'true' } })).toEqual([
      'attr.modded:unknown_field',
    ]);
    expect(await f.titles({ attributes: { modded: 'true' } })).toEqual([]);
  });

  it('filtra por campos propios con las claves y opciones que define la colección', async () => {
    const f = await fixture();
    expect(await f.titles({ customValues: { cf_hours001: '12' } })).toEqual(['Ico']);
    expect(await f.titles({ customValues: { cf_shelf001: 'o_top00001' } })).toHaveLength(1);
    expect(await f.titles({ customValues: { cf_shelf001: 'o_down0001' } })).toHaveLength(2);
    expect(
      await f.titles({
        customValues: { cf_shelf001: 'o_down0001' },
        attributes: { format: 'digital' },
      }),
    ).toEqual(['Ico']);
  });

  it('rechaza claves de campos propios desconocidas, valores inválidos y tipos sin filtro', async () => {
    const f = await fixture();
    expect(
      await f.issues({
        customValues: {
          region: 'pal',
          cf_hours001: 'muchas',
          cf_shelf001: 'o_nope0001',
          cf_value001: '10',
        },
      }),
    ).toEqual([
      'cf.region:unknown_field',
      'cf.cf_hours001:invalid_value',
      'cf.cf_shelf001:invalid_value',
      'cf.cf_value001:unsupported_filter',
    ]);
    const attributes = Object.fromEntries(
      Array.from({ length: 6 }, (_, i) => [`k${String(i)}`, 'x']),
    );
    const customValues = Object.fromEntries(
      Array.from({ length: 5 }, (_, i) => [`cf_${String(i)}`, 'x']),
    );
    expect(await f.issues({ attributes, customValues })).toContain('attr:too_many_filters');
  });
});
