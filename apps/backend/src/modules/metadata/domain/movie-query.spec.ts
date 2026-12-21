import { MovieQuery } from './movie-query.js';

describe('MovieQuery', () => {
  it('normaliza los espacios y aplica el límite por defecto', () => {
    const query = MovieQuery.create({ text: '  blade   runner ' });

    expect(query.ok && [query.value.text, query.value.year, query.value.limit]).toEqual([
      'blade runner',
      null,
      10,
    ]);
  });

  it('distingue el año en la clave de caché', () => {
    const a = MovieQuery.create({ text: 'Dune', year: 1984 });
    const b = MovieQuery.create({ text: 'dune', year: 2021 });

    expect(a.ok && a.value.cacheKey).toBe('movie|dune|1984|10');
    expect(b.ok && b.value.cacheKey).toBe('movie|dune|2021|10');
  });

  it.each([
    [{ text: 'a' }, 'text'],
    [{ text: 'dune', limit: 0 }, 'limit'],
    [{ text: 'dune', year: 1500 }, 'year'],
    [{ text: 'dune', year: 1984.5 }, 'year'],
  ])('rechaza consultas fuera de rango (%#)', (input, path) => {
    const query = MovieQuery.create(input);

    expect(query.ok ? null : query.error.issues[0]?.path).toBe(path);
  });
});
