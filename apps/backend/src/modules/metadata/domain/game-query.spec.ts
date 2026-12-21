import { GameQuery } from './game-query.js';
import { SEARCH_MAX_LIMIT, SEARCH_TEXT_MAX_LENGTH } from './search-text.js';

describe('GameQuery', () => {
  it('normaliza los espacios y aplica el límite por defecto', () => {
    const result = GameQuery.create({ text: '  Shadow   of the\tColossus ' });

    expect(result.ok && result.value.text).toBe('Shadow of the Colossus');
    expect(result.ok && result.value.limit).toBe(10);
    expect(result.ok && result.value.platformId).toBeNull();
  });

  it.each(['', ' a ', 'x'.repeat(SEARCH_TEXT_MAX_LENGTH + 1)])(
    'rechaza un texto demasiado corto o largo (%#)',
    (text) => {
      const result = GameQuery.create({ text });
      expect(result.ok ? null : result.error.issues).toEqual([
        { path: 'text', code: 'metadata.query_length' },
      ]);
    },
  );

  it.each([0, SEARCH_MAX_LIMIT + 1, 1.5])('rechaza el límite %s', (limit) => {
    const result = GameQuery.create({ text: 'ico', limit });
    expect(result.ok ? null : result.error.issues).toEqual([
      { path: 'limit', code: 'metadata.query_limit' },
    ]);
  });

  it('da la misma clave de caché sin importar mayúsculas', () => {
    const a = GameQuery.create({ text: 'ICO', platformId: 'p1', limit: 5 });
    const b = GameQuery.create({ text: 'ico', platformId: 'p1', limit: 5 });
    expect(a.ok && a.value.cacheKey).toBe(b.ok && b.value.cacheKey);
    expect(a.ok && a.value.cacheKey).toBe('ico|p1|5');
  });

  it('normaliza las etiquetas: sin repetidas ni vacías', () => {
    const result = GameQuery.create({ text: 'ico', tags: [' Stealth ', 'stealth', '', 'Shooter'] });
    expect(result.ok && result.value.tags).toEqual(['Stealth', 'Shooter']);
  });

  it.each([[['a', 'b', 'c', 'd', 'e', 'f']], [['x'.repeat(41)]]])(
    'rechaza demasiadas etiquetas o demasiado largas (%#)',
    (tags) => {
      const result = GameQuery.create({ text: 'ico', tags });
      expect(result.ok ? null : result.error.issues).toEqual([
        { path: 'tags', code: 'metadata.query_tags' },
      ]);
    },
  );

  it('con etiquetas pide un margen al proveedor, y la caché no depende de ellas', () => {
    const plain = GameQuery.create({ text: 'ico', limit: 5 });
    const a = GameQuery.create({ text: 'ico', limit: 5, tags: ['stealth'] });
    const b = GameQuery.create({ text: 'ico', limit: 5, tags: ['shooter'] });
    expect(plain.ok && plain.value.providerLimit).toBe(5);
    expect(a.ok && a.value.providerLimit).toBe(40);
    expect(a.ok && a.value.cacheKey).toBe(b.ok && b.value.cacheKey);
  });
});
