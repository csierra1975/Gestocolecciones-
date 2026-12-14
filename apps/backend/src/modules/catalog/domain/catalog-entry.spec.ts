import { CatalogEntry, normalizeTitle } from './catalog-entry.js';

describe('CatalogEntry', () => {
  const entry = CatalogEntry.restore({
    id: 'e1',
    typeId: 'videogames',
    kind: 'game',
    title: 'Pokémon: Edición Roja',
    data: { summary: 'x' },
    externalRefs: [{ provider: 'igdb', externalId: '1561', url: null }],
    fetchedAt: null,
  });

  it('normaliza el título para buscar', () => {
    expect(entry.normalizedTitle).toBe('pokemon edicion roja');
    expect(normalizeTitle('  FINAL   Fantasy X-2 ')).toBe('final fantasy x 2');
  });

  it('encuentra la referencia de un proveedor', () => {
    expect(entry.referenceFor('igdb')?.externalId).toBe('1561');
    expect(entry.referenceFor('rawg')).toBeUndefined();
    expect([entry.id, entry.typeId, entry.kind, entry.title]).toEqual([
      'e1',
      'videogames',
      'game',
      'Pokémon: Edición Roja',
    ]);
    expect([entry.data, entry.externalRefs.length, entry.fetchedAt]).toEqual([
      { summary: 'x' },
      1,
      null,
    ]);
  });
});
