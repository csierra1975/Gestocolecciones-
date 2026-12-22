import type { CollectionTypeDefinition } from '../collection-type-definition.js';
import { fieldBuilders } from './field-builders.js';

const PREFIX = 'collectionTypes.videogames';

const { factList, field, choice, template, shortText, privateText, conditionOptions } =
  fieldBuilders(PREFIX);

const DEFECTS = conditionOptions('defects', [
  'sun_fade',
  'yellowing',
  'scratches',
  'disc_scratched',
  'box_damaged',
  'corner_damage',
  'price_sticker',
  'handwriting',
  'water_damage',
  'smoke_odor',
  'missing_parts',
  'label_damaged',
]);

const platform = field('platform', 'platform', { required: true, promoted: true });
const REGIONS = ['pal', 'ntsc_u', 'ntsc_j', 'ntsc_c', 'region_free'];
const region = choice('region', 'region', REGIONS);
const WORKING_STATUSES = ['working', 'faulty', 'not_working'];
const workingStatus = choice('workingStatus', 'workingStatus', WORKING_STATUSES);

/**
 * Tipo Videojuegos, versión 1: Juego, Consola/Hardware y Accesorio. Son los campos de la
 * copia del usuario (`Item.attributes`); los de la obra viven en la ficha del catálogo.
 */
export const VIDEOGAMES_TYPE: CollectionTypeDefinition = {
  id: 'videogames',
  version: 1,
  labelKey: `${PREFIX}.label`,
  kinds: [
    {
      kind: 'game',
      labelKey: `${PREFIX}.kinds.game`,
      condition: {
        components: conditionOptions('components', ['box', 'manual', 'media', 'inserts']),
        defects: DEFECTS,
      },
      fields: [
        platform,
        region,
        choice('format', 'format', ['physical', 'digital'], { required: true }),
        shortText('edition'),
        choice('completeness', 'completeness', ['loose', 'boxed', 'complete', 'sealed']),
        field('hasManual', 'boolean'),
        field('hasBox', 'boolean'),
        shortText('barcode', 32),
        privateText('serialCode', 50),
        choice(
          'languages',
          'language',
          ['es', 'en', 'fr', 'de', 'it', 'pt', 'ja', 'zh', 'ko', 'other'],
          { multiple: true },
        ),
        choice('digitalStore', 'digitalStore', [
          'steam',
          'psn',
          'eshop',
          'xbox',
          'gog',
          'epic',
          'other',
        ]),
        choice('playStatus', 'playStatus', [
          'not_started',
          'playing',
          'finished',
          'completed',
          'abandoned',
        ]),
      ],
    },
    {
      kind: 'hardware',
      labelKey: `${PREFIX}.kinds.hardware`,
      condition: {
        components: conditionOptions('components', [
          'shell',
          'box',
          'controllers',
          'cables',
          'manuals',
        ]),
        defects: DEFECTS,
      },
      fields: [
        platform,
        shortText('model'),
        shortText('hardwareRevision'),
        shortText('edition'),
        region,
        privateText('serialNumber'),
        shortText('storage', 50),
        field('includedItems', 'textList', { constraints: { maxItems: 30, maxLength: 100 } }),
        field('modded', 'boolean'),
        workingStatus,
      ],
    },
    {
      kind: 'accessory',
      labelKey: `${PREFIX}.kinds.accessory`,
      condition: {
        components: conditionOptions('components', ['shell', 'box', 'manual']),
        defects: DEFECTS,
      },
      fields: [
        platform,
        choice('accessoryType', 'accessoryType', [
          'controller',
          'memory_card',
          'cable',
          'peripheral',
          'other',
        ]),
        shortText('model'),
        shortText('manufacturer'),
        region,
        workingStatus,
      ],
    },
  ],
  work: {
    identifyBy: ['barcode', 'photo', 'voice'],
    kind: 'game',
    facts: [factList('developers'), factList('publishers'), factList('genres')],
    subtitleFacts: [],
    // El buscador de juegos es propio (plataformas, etiquetas, foto y voz) y no usa el común.
    searchFilters: [],
    catalogMatch: 'title',
    cover: { ratio: '3 / 4', crop: true },
  },
  customFieldTemplates: [
    template('hoursPlayed', 'number', { constraints: { integer: true, min: 0, max: 100_000 } }),
    template('favorite', 'boolean'),
    template('difficultyPlayed', 'select', { options: ['easy', 'normal', 'hard', 'extreme'] }),
    template('personalRating', 'rating'),
    template('estimatedValue', 'money'),
    template('shelfLocation', 'text', { constraints: { maxLength: 100 } }),
    template('lentTo', 'text', { constraints: { maxLength: 100 } }),
  ],
};
