import type { CollectionTypeDefinition } from '../collection-type-definition.js';
import { fieldBuilders } from './field-builders.js';

const PREFIX = 'collectionTypes.books';

const {
  fact,
  factChoice,
  factList,
  field,
  choice,
  searchFilter,
  template,
  shortText,
  conditionOptions,
} = fieldBuilders(PREFIX);

const LANGUAGES = [
  'es',
  'en',
  'ca',
  'gl',
  'eu',
  'fr',
  'de',
  'it',
  'pt',
  'la',
  'ja',
  'zh',
  'ru',
  'other',
];

const YEAR = {
  constraints: { integer: true, min: 1000, max: 2200 },
  numberFormat: 'year',
} as const;

/**
 * Tipo Libros, versión 1 (ADR 086). Una ficha es una edición (normalmente, un ISBN); la firma, la
 * numeración, la sobrecubierta y la lectura son de cada copia. Las fichas salen de Open Library.
 */
export const BOOKS_TYPE: CollectionTypeDefinition = {
  id: 'books',
  version: 1,
  labelKey: `${PREFIX}.label`,
  kinds: [
    {
      kind: 'book',
      labelKey: `${PREFIX}.kinds.book`,
      condition: {
        components: conditionOptions('components', [
          'cover',
          'spine',
          'pages',
          'dust_jacket',
          'slipcase',
        ]),
        defects: conditionOptions('defects', [
          'corner_wear',
          'spine_creased',
          'sun_fade',
          'yellowing',
          'foxing',
          'loose_pages',
          'missing_pages',
          'underlining',
          'handwriting',
          'library_marks',
          'jacket_damaged',
          'price_sticker',
          'water_damage',
          'smoke_odor',
        ]),
      },
      fields: [
        choice('format', 'format', ['hardcover', 'paperback', 'pocket', 'digital']),
        shortText('edition'),
        field('printing', 'number', { constraints: { integer: true, min: 1, max: 1_000 } }),
        field('signed', 'boolean'),
        field('numbered', 'boolean'),
        field('dustJacket', 'boolean'),
        choice('readStatus', 'readStatus', ['not_read', 'reading', 'read', 'abandoned']),
      ],
    },
  ],
  work: {
    kind: 'book',
    facts: [
      factList('authors'),
      fact('publisher', 'text', { constraints: { maxLength: 200 } }),
      // Casi nunca se conoce el día: el año es un dato de la ficha y no una fecha inventada.
      fact('releaseYear', 'number', YEAR),
      fact('isbn13', 'text', { constraints: { minLength: 13, maxLength: 13 } }),
      fact('pageCount', 'number', { constraints: { integer: true, min: 1, max: 100_000 } }),
      factChoice('language', 'language', LANGUAGES),
      fact('series', 'text', { constraints: { maxLength: 300 } }),
    ],
    subtitleFacts: ['authors', 'publisher'],
    searchFilters: [
      searchFilter('author', 'text', { constraints: { maxLength: 60 } }),
      searchFilter('publisher', 'text', { constraints: { maxLength: 60 } }),
      searchFilter('year', 'number', YEAR),
    ],
    // Tener una edición no puede esconder las demás del mismo libro.
    catalogMatch: 'identifier',
    identifiers: ['isbn13'],
    identifyBy: ['barcode'],
    groupings: ['authors'],
    searchLimit: 20,
    cover: { ratio: '2 / 3', crop: false },
  },
  customFieldTemplates: [
    template('favorite', 'boolean'),
    template('personalRating', 'rating'),
    template('estimatedValue', 'money'),
    template('shelfLocation', 'text', { constraints: { maxLength: 100 } }),
    template('lentTo', 'text', { constraints: { maxLength: 100 } }),
  ],
};
