import type { CollectionTypeDefinition } from '../collection-type-definition.js';
import type { DataType, FieldConstraints, FieldDefinition } from '../field-definition.js';

const PREFIX = 'collectionTypes.videogames';

const field = (
  key: string,
  dataType: DataType,
  extra: { required?: boolean; constraints?: FieldConstraints; promoted?: boolean } = {},
): FieldDefinition => ({
  key,
  labelKey: `${PREFIX}.fields.${key}`,
  dataType,
  required: extra.required ?? false,
  ...(extra.constraints ? { constraints: extra.constraints } : {}),
  ...(extra.promoted ? { promoted: true } : {}),
});

/** Campo select o multiselect cuyas opciones se traducen con `options.<lista>.<valor>`. */
const choice = (
  key: string,
  list: string,
  values: readonly string[],
  extra: { required?: boolean; multiple?: boolean } = {},
): FieldDefinition => ({
  ...field(key, extra.multiple ? 'multiselect' : 'select', extra),
  options: values.map((value) => ({ value, labelKey: `${PREFIX}.options.${list}.${value}` })),
});

/** Plantilla de campo personalizado sugerida (etiqueta y opciones en `templates.<clave>`). */
const template = (
  key: string,
  dataType: DataType,
  extra: { constraints?: FieldConstraints; options?: readonly string[] } = {},
): FieldDefinition => ({
  key,
  labelKey: `${PREFIX}.templates.${key}.label`,
  dataType,
  required: false,
  ...(extra.constraints ? { constraints: extra.constraints } : {}),
  ...(extra.options
    ? {
        options: extra.options.map((value) => ({
          value,
          labelKey: `${PREFIX}.templates.${key}.options.${value}`,
        })),
      }
    : {}),
});

const shortText = (key: string, maxLength = 100): FieldDefinition =>
  field(key, 'text', { constraints: { maxLength } });

/** Texto sensible: identifica la unidad concreta y no se comparte nunca. */
const privateText = (key: string, maxLength = 100): FieldDefinition => ({
  ...shortText(key, maxLength),
  private: true,
});

const conditionOptions = (list: string, values: readonly string[]) =>
  values.map((value) => ({ value, labelKey: `${PREFIX}.condition.${list}.${value}` }));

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
