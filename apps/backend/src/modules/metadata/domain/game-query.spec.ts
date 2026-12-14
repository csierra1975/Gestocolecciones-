import { GAME_QUERY_MAX_LENGTH, GAME_QUERY_MAX_LIMIT, GameQuery } from './game-query.js';

describe('GameQuery', () => {
  it('normaliza los espacios y aplica el límite por defecto', () => {
    const result = GameQuery.create({ text: '  Shadow   of the\tColossus ' });

    expect(result.ok && result.value.text).toBe('Shadow of the Colossus');
    expect(result.ok && result.value.limit).toBe(10);
    expect(result.ok && result.value.platformId).toBeNull();
  });

  it.each(['', ' a ', 'x'.repeat(GAME_QUERY_MAX_LENGTH + 1)])(
    'rechaza un texto demasiado corto o largo (%#)',
    (text) => {
      const result = GameQuery.create({ text });
      expect(result.ok ? null : result.error.issues).toEqual([
        { path: 'text', code: 'metadata.query_length' },
      ]);
    },
  );

  it.each([0, GAME_QUERY_MAX_LIMIT + 1, 1.5])('rechaza el límite %s', (limit) => {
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
});
