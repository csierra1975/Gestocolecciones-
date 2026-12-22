import type { CollectionTypeDefinition } from '../collection-type-definition.js';
import { fieldBuilders } from './field-builders.js';

const PREFIX = 'collectionTypes.movies';

const { fact, factList, field, choice, template, shortText, conditionOptions } =
  fieldBuilders(PREFIX);

const LANGUAGES = ['es', 'en', 'fr', 'de', 'it', 'pt', 'ja', 'zh', 'ko', 'other'];

/**
 * Tipo Películas, versión 1 (ADR 070): una clase, Película. Son los campos de la copia del
 * usuario (`Item.attributes`): formato, región, edición, idiomas... Los de la obra (dirección,
 * reparto, sinopsis, duración) viven en la ficha del catálogo, que se rellena desde TMDB.
 */
export const MOVIES_TYPE: CollectionTypeDefinition = {
  id: 'movies',
  version: 1,
  labelKey: `${PREFIX}.label`,
  kinds: [
    {
      kind: 'movie',
      labelKey: `${PREFIX}.kinds.movie`,
      condition: {
        components: conditionOptions('components', [
          'case',
          'discs',
          'slipcover',
          'booklet',
          'inserts',
        ]),
        defects: conditionOptions('defects', [
          'disc_scratched',
          'case_cracked',
          'slipcover_damaged',
          'sun_fade',
          'price_sticker',
          'handwriting',
          'water_damage',
          'smoke_odor',
          'missing_parts',
          'rental_copy',
        ]),
      },
      fields: [
        choice(
          'format',
          'format',
          ['dvd', 'bluray', 'uhd_bluray', 'bluray_3d', 'vhs', 'laserdisc', 'umd', 'vcd', 'digital'],
          { required: true },
        ),
        choice('region', 'region', [
          'region_free',
          'dvd_1',
          'dvd_2',
          'dvd_3',
          'dvd_4',
          'dvd_5',
          'dvd_6',
          'bluray_a',
          'bluray_b',
          'bluray_c',
        ]),
        choice('videoStandard', 'videoStandard', ['pal', 'ntsc']),
        shortText('edition'),
        choice('packaging', 'packaging', [
          'keep_case',
          'steelbook',
          'digipak',
          'slipcase',
          'mediabook',
          'box_set',
          'other',
        ]),
        field('discCount', 'number', { constraints: { integer: true, min: 1, max: 100 } }),
        choice('audioLanguages', 'language', LANGUAGES, { multiple: true }),
        choice('subtitleLanguages', 'language', LANGUAGES, { multiple: true }),
        shortText('barcode', 32),
        choice('digitalStore', 'digitalStore', [
          'apple_tv',
          'google_play',
          'prime_video',
          'movies_anywhere',
          'rakuten',
          'other',
        ]),
        choice('watchStatus', 'watchStatus', ['not_watched', 'watched', 'rewatch_pending']),
      ],
    },
  ],
  work: {
    kind: 'movie',
    facts: [
      fact('originalTitle', 'text', { constraints: { maxLength: 500 } }),
      fact('runtimeMinutes', 'number', {
        constraints: { integer: true, min: 1 },
        numberFormat: 'minutes',
      }),
      factList('directors'),
      factList('cast'),
      factList('genres'),
    ],
    subtitleFacts: ['originalTitle'],
    searchFilters: [
      {
        key: 'year',
        labelKey: `${PREFIX}.search.year`,
        dataType: 'number',
        required: false,
        constraints: { integer: true, min: 1870, max: 2200 },
        numberFormat: 'year',
      },
    ],
    catalogMatch: 'title',
    cover: { ratio: '2 / 3', crop: true },
  },
  customFieldTemplates: [
    template('timesWatched', 'number', { constraints: { integer: true, min: 0, max: 10_000 } }),
    template('favorite', 'boolean'),
    template('personalRating', 'rating'),
    template('estimatedValue', 'money'),
    template('shelfLocation', 'text', { constraints: { maxLength: 100 } }),
    template('lentTo', 'text', { constraints: { maxLength: 100 } }),
  ],
};
