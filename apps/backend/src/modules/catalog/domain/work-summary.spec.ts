import { workSummary } from './work-summary.js';

const raw = {
  id: 'e1',
  coverUrl: 'https://images.igdb.com/co1.jpg',
  releaseDate: '2005-10-18',
  provider: 'igdb',
  facts: {
    setName: '151',
    collectorNumber: 25,
    artist: '',
    authors: ['Ana', 'Luis'],
    tags: [],
    mixed: ['a', 1],
  },
};

describe('workSummary', () => {
  it('saca la portada, el año, el proveedor y los datos que son texto o listas de textos', () => {
    expect(workSummary(raw)).toEqual({
      id: 'e1',
      coverUrl: 'https://images.igdb.com/co1.jpg',
      releaseYear: 2005,
      provider: 'igdb',
      facts: { setName: '151', authors: ['Ana', 'Luis'] },
    });
  });

  it('sin fecha usa el año suelto, si es un año', () => {
    const year = (releaseYear: unknown, releaseDate: unknown = null) =>
      workSummary({ ...raw, releaseDate, releaseYear }).releaseYear;
    expect(year(2001)).toBe(2001);
    expect(year(2001, '2005-10-18')).toBe(2005);
    expect(year('2001')).toBeNull();
    expect(year(-3)).toBeNull();
  });

  it.each([
    ['http://images.igdb.com/co1.jpg', '2005'],
    ['javascript:alert(1)', 2005],
    ['https://', null],
    [undefined, undefined],
  ])('descarta datos del proveedor sin la forma esperada (%s, %s)', (coverUrl, releaseDate) => {
    expect(workSummary({ ...raw, coverUrl, releaseDate })).toMatchObject({
      coverUrl: null,
      releaseYear: null,
    });
  });
});
