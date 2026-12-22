import { workSummary } from './work-summary.js';

const raw = {
  id: 'e1',
  coverUrl: 'https://images.igdb.com/co1.jpg',
  releaseDate: '2005-10-18',
  provider: 'igdb',
  facts: { setName: '151', collectorNumber: 25, artist: '' },
};

describe('workSummary', () => {
  it('saca la portada, el año, el proveedor y los datos que son texto', () => {
    expect(workSummary(raw)).toEqual({
      id: 'e1',
      coverUrl: 'https://images.igdb.com/co1.jpg',
      releaseYear: 2005,
      provider: 'igdb',
      facts: { setName: '151' },
    });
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
