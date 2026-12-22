import {
  arrangementFor,
  CARD_FIELDS,
  offeredBy,
  traitsOf,
  cardFacts,
  creditsOf,
  groupLabel,
  sectionsOf,
} from './collection-view-model';
import {
  aListedItem,
  BOARDGAMES,
  BOOKS,
  MAGIC_CARDS,
  MOVIES,
  PLATFORMS,
  PS2,
  VIDEOGAMES,
} from './collections.testing';

const context = {
  locale: 'es',
  currency: 'EUR',
  platformNames: new Map(PLATFORMS.map((p) => [p.id, p.name])),
};
const work = { coverUrl: null, releaseYear: 2005, provider: 'igdb', subtitle: null };

describe('modelo de las vistas de colección', () => {
  it('reparte los ítems en grupos, sin los que aún no tienen ninguno cargado', () => {
    const items = ['1', '1', '2'].map((group, i) => aListedItem({ id: String(i), group }));
    const groups = ['1', '2', '3'].map((key) => ({ key, count: 5 }));
    expect(sectionsOf(items, groups).map((s) => [s.group?.key, s.items.length])).toEqual([
      ['1', 2],
      ['2', 1],
    ]);
    expect(sectionsOf(items, [])).toEqual([{ group: null, items }]);
    expect(sectionsOf([], [])).toEqual([]);
  });

  it('nombra cada grupo', () => {
    expect(groupLabel('platform', PS2, context)).toEqual({ text: 'PlayStation 2' });
    expect(groupLabel('platform', 'none', context)).toEqual({ key: 'items.groups.none.platform' });
    expect(groupLabel('releaseYear', '2005', context)).toEqual({ text: '2005' });
    expect(groupLabel('status', 'sold', context)).toEqual({ key: 'items.status.sold' });
    const value = (key: string, currency = 'EUR') =>
      JSON.stringify(groupLabel('value', key, { ...context, currency })).replaceAll('\u00a0', ' ');
    expect(value('0-1000')).toContain('"to":"10 €"');
    expect(value('1000-2500')).toContain('"from":"10 €","to":"25 €"');
    expect(value('25000-')).toContain('"from":"250 €"');
    // Sin céntimos, el tramo va en yenes enteros.
    expect(value('1000-2500', 'JPY')).toMatch(/1\.?000 JPY|1\.?000 ¥/);
  });

  it('una colección sin plataformas no se ordena ni agrupa por ellas', () => {
    const remembered = { sort: 'platform', order: 'asc', group: 'platform' } as const;
    expect(arrangementFor(remembered, VIDEOGAMES)).toEqual(remembered);
    expect(arrangementFor(remembered, MOVIES)).toEqual({});
    expect(arrangementFor({ sort: 'title', order: 'asc', group: 'status' }, MOVIES)).toEqual({
      sort: 'title',
      order: 'asc',
      group: 'status',
    });
  });

  it('solo las cartas se agrupan por expansión', () => {
    const remembered = { sort: 'title', order: 'asc', group: 'setName' } as const;
    expect(arrangementFor(remembered, MAGIC_CARDS)).toEqual(remembered);
    expect(arrangementFor(remembered, VIDEOGAMES)).toEqual({ sort: 'title', order: 'asc' });
    expect(groupLabel('setName', 'Bloomburrow', context)).toEqual({ text: 'Bloomburrow' });
    expect(groupLabel('setName', 'none', context)).toEqual({ key: 'items.groups.none.setName' });
    const item = aListedItem({ work: { ...work, subtitle: 'Bloomburrow · 1' } });
    expect(cardFacts(item, ['setName'], context).setName).toBe('Bloomburrow · 1');
  });

  it('sin fichas de obra no se ordena ni agrupa por año', () => {
    const remembered = { sort: 'releaseYear', order: 'desc', group: 'releaseYear' } as const;
    expect(arrangementFor(remembered, BOOKS)).toEqual(remembered);
    expect(arrangementFor(remembered, BOARDGAMES)).toEqual({});
    expect(CARD_FIELDS.filter(offeredBy(traitsOf(BOARDGAMES)))).toEqual([
      'edition',
      'status',
      'condition',
      'value',
      'quantity',
    ]);
  });

  it('solo los libros se agrupan por autor', () => {
    const remembered = { sort: 'title', order: 'asc', group: 'authors' } as const;
    expect(arrangementFor(remembered, BOOKS)).toEqual(remembered);
    expect(arrangementFor(remembered, MAGIC_CARDS)).toEqual({ sort: 'title', order: 'asc' });
    expect(CARD_FIELDS.filter(offeredBy(traitsOf(BOOKS)))).not.toContain('setName');
    expect(CARD_FIELDS.filter(offeredBy(traitsOf(MAGIC_CARDS)))).not.toContain('authors');
    expect(groupLabel('authors', 'Terry Pratchett', context)).toEqual({ text: 'Terry Pratchett' });
    const item = aListedItem({ work: { ...work, subtitle: 'Terry Pratchett · Minotauro' } });
    expect(cardFacts(item, ['authors'], context).authors).toBe('Terry Pratchett · Minotauro');
  });

  it('enseña solo los datos elegidos y que el ítem tiene', () => {
    const item = aListedItem({
      attributes: { edition: 'Platinum' },
      purchasePrice: { amountMinor: 2550, currency: 'EUR' },
      condition: { grade: 'good' },
      quantity: 2,
      work,
    });
    expect(cardFacts(item, ['edition'], context)).toMatchObject({
      edition: 'Platinum',
      platform: null,
      value: null,
      status: null,
    });
    const all = cardFacts(item, CARD_FIELDS, context);
    expect(all).toMatchObject({
      platform: 'PlayStation 2',
      releaseYear: 2005,
      status: 'owned',
      condition: 'good',
      quantity: 2,
    });
    expect(all.value).toMatch(/25,50\s€/);
    expect(cardFacts(aListedItem(), CARD_FIELDS, context)).toMatchObject({
      releaseYear: null,
      edition: null,
      value: null,
      quantity: null,
    });
  });

  it('cita una vez a cada proveedor', () => {
    expect(
      creditsOf([
        aListedItem({ work }),
        aListedItem({ work }),
        aListedItem({ work: { ...work, provider: 'otro' } }),
        aListedItem(),
      ]),
    ).toEqual([
      { provider: 'igdb', url: 'https://www.igdb.com' },
      { provider: 'otro', url: null },
    ]);
  });
});
