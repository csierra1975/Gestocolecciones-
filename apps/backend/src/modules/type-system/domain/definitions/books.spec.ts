import { createTypeRegistry } from '../../type-system.module.js';
import { BOOKS_TYPE } from './books.js';

describe('tipo Libros (ADR 086)', () => {
  it('está registrado con una sola clase', () => {
    expect(createTypeRegistry().find('books')).toBe(BOOKS_TYPE);
    expect(BOOKS_TYPE.kinds.map(({ kind }) => kind)).toEqual(['book']);
  });

  it('separa lo de la copia de lo de la edición', () => {
    expect(BOOKS_TYPE.kinds[0]?.fields.map(({ key }) => key)).toEqual([
      'format',
      'edition',
      'printing',
      'signed',
      'numbered',
      'dustJacket',
      'readStatus',
    ]);
    expect(BOOKS_TYPE.work?.facts.map(({ key }) => key)).toEqual([
      'authors',
      'publisher',
      'releaseYear',
      'isbn13',
      'pageCount',
      'language',
      'series',
    ]);
  });

  it('identifica la edición por su ISBN, que se puede escanear, y agrupa por autor', () => {
    expect(BOOKS_TYPE.work).toMatchObject({
      catalogMatch: 'identifier',
      identifiers: ['isbn13'],
      identifyBy: ['barcode'],
      groupings: ['authors'],
      subtitleFacts: ['authors', 'publisher'],
    });
  });
});
