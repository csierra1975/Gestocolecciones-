import type { ProviderWorkDetails } from '../domain/work-metadata.js';

const book = (
  externalId: string,
  title: string,
  authors: readonly string[],
  edition: { readonly publisher: string; readonly year: number; readonly isbn13: string },
): ProviderWorkDetails => ({
  provider: 'openlibrary',
  externalId,
  title,
  releaseYear: edition.year,
  coverUrl: 'https://covers.openlibrary.org/b/id/15156378-L.jpg',
  sourceUrl: `https://openlibrary.org/books/${externalId}`,
  summary: null,
  releaseDate: null,
  facts: {
    authors,
    publisher: edition.publisher,
    releaseYear: edition.year,
    isbn13: edition.isbn13,
    pageCount: 592,
    language: 'es',
    series: null,
  },
});

/** Dos ediciones del mismo libro y otro de dos autores, para tests y e2e. */
export const SOMBRA_BOOKET = book('OL37070014M', 'La sombra del viento', ['Carlos Ruiz Zafón'], {
  publisher: 'Booket',
  year: 2016,
  isbn13: '9788408163435',
});
export const SOMBRA_PLANETA = book('OL63641787M', 'La sombra del viento', ['Carlos Ruiz Zafón'], {
  publisher: 'Planeta',
  year: 2001,
  isbn13: '9788408043645',
});
export const BUENOS_PRESAGIOS = book(
  'OL1000001M',
  'Buenos presagios',
  ['Terry Pratchett', 'Neil Gaiman'],
  { publisher: 'Minotauro', year: 2019, isbn13: '9788445006917' },
);
export const BOOK_FIXTURES: readonly ProviderWorkDetails[] = [
  SOMBRA_BOOKET,
  SOMBRA_PLANETA,
  BUENOS_PRESAGIOS,
];
