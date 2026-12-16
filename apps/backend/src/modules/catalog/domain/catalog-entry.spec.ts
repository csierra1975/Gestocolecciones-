import { titleSimilarity, CatalogEntry, normalizeTitle } from './catalog-entry.js';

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

describe('CatalogEntry.refreshed', () => {
  const entry = CatalogEntry.restore({
    id: 'e1',
    typeId: 'videogames',
    kind: 'game',
    title: 'Shadow of the Colosus',
    data: { summary: 'Vieja.', coverUrl: 'https://images.example.com/old.jpg' },
    externalRefs: [
      { provider: 'igdb', externalId: '1', url: null },
      { provider: 'rawg', externalId: 'sotc', url: 'https://rawg.io/games/sotc' },
    ],
    fetchedAt: new Date('2026-01-01T00:00:00.000Z'),
  });
  const at = new Date('2026-12-20T00:00:00.000Z');

  it('aplica los datos del proveedor y solo toca su referencia', () => {
    const refreshed = entry.refreshed(
      {
        provider: 'igdb',
        title: 'Shadow of the Colossus',
        url: 'https://www.igdb.com/games/sotc',
        data: { summary: 'Nueva.' },
      },
      at,
    );

    expect(refreshed.title).toBe('Shadow of the Colossus');
    expect(refreshed.data).toEqual({
      summary: 'Nueva.',
      coverUrl: 'https://images.example.com/old.jpg',
    });
    expect(refreshed.externalRefs.map((ref) => ref.url)).toEqual([
      'https://www.igdb.com/games/sotc',
      'https://rawg.io/games/sotc',
    ]);
    expect(refreshed.fetchedAt).toEqual(at);
    expect(entry.title).toBe('Shadow of the Colosus');
  });

  it('sin datos conserva la ficha y anota la consulta', () => {
    const refreshed = entry.refreshed(null, at);
    expect(refreshed.title).toBe(entry.title);
    expect(refreshed.data).toEqual(entry.data);
    expect(refreshed.fetchedAt).toEqual(at);
  });
});

describe('titleSimilarity', () => {
  it('es 1 con el mismo título, sin mirar mayúsculas, tildes ni signos', () => {
    expect(titleSimilarity('Pokémon: Oro', 'POKEMON ORO')).toBe(1);
  });

  it('da un parecido alto con errores sueltos y bajo con otro juego', () => {
    expect(titleSimilarity('Shadow of the Colossus', 'shadow of the colosus')).toBeGreaterThan(0.6);
    expect(titleSimilarity('Super Mario Galaxy', 'Super Mario Odyssey')).toBeLessThan(0.6);
  });

  it('sin texto no se parece a nada', () => {
    expect(titleSimilarity('', 'Ico')).toBe(0);
  });
});
