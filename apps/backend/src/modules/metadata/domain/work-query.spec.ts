import { WorkQuery } from './work-query.js';

describe('WorkQuery', () => {
  it('normaliza los espacios y aplica el límite por defecto', () => {
    const query = WorkQuery.create({ typeId: 'movies', text: '  blade   runner ' });

    expect(query.ok && [query.value.text, query.value.filters, query.value.limit]).toEqual([
      'blade runner',
      {},
      10,
    ]);
  });

  it('distingue el tipo y los filtros en la clave de caché, no su orden ni las mayúsculas', () => {
    const keyOf = (typeId: string, text: string, filters?: Record<string, unknown>) => {
      const query = WorkQuery.create({ typeId, text, filters });
      return query.ok ? query.value.cacheKey : null;
    };

    expect(keyOf('movies', 'Dune')).toBe('movies|dune|*|10');
    expect(keyOf('movies', 'dune', { year: 1984 })).not.toBe(
      keyOf('movies', 'dune', { year: 2021 }),
    );
    expect(keyOf('books', 'dune')).not.toBe(keyOf('movies', 'dune'));
    expect(keyOf('books', 'dune', { a: 1, b: 2 })).toBe(keyOf('books', 'dune', { b: 2, a: 1 }));
  });

  it.each([
    [{ text: 'a' }, 'text'],
    [{ text: 'dune', limit: 0 }, 'limit'],
  ])('rechaza consultas fuera de rango (%#)', (input, path) => {
    const query = WorkQuery.create({ typeId: 'movies', ...input });

    expect(query.ok ? null : query.error.issues[0]?.path).toBe(path);
  });
});
