import { AMELIE } from '../testing/movie.fixtures.js';
import { matchesFilters, subtitleOf } from './work-metadata.js';

describe('subtitleOf', () => {
  const facts = { setName: 'Escarlata y Púrpura 151', number: 25, artists: ['A', 'B'], empty: [] };

  it('une en orden los datos que distinguen la obra', () => {
    expect(subtitleOf(facts, ['setName', 'number'])).toBe('Escarlata y Púrpura 151 · 25');
    expect(subtitleOf(facts, ['artists'])).toBe('A, B');
  });

  it('es null si no se conoce ninguno', () => {
    expect(subtitleOf(facts, [])).toBeNull();
    expect(subtitleOf(facts, ['empty', 'missing'])).toBeNull();
  });
});

describe('matchesFilters', () => {
  it.each([
    [{}, true],
    [{ year: 2001 }, true],
    [{ year: 1999 }, false],
    [{ runtimeMinutes: 122 }, true],
    [{ genres: 'comedia' }, true],
    [{ genres: 'terror' }, false],
    [{ year: 2001, setCode: 'x' }, false],
  ])('compara el año y los datos de la ficha (%j)', (filters, expected) => {
    expect(matchesFilters(AMELIE, filters)).toBe(expected);
  });
});
