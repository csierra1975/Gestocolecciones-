import type { CollectionTypeDefinition } from '../collection-type-definition.js';
import { CARD_GRADES } from '../condition-scales.js';
import type { FieldDefinition } from '../field-definition.js';
import { fieldBuilders } from './field-builders.js';

/** Textos que comparten todos los juegos de cartas. */
const common = fieldBuilders('collectionTypes.cards');

const LANGUAGES = ['es', 'en', 'fr', 'de', 'it', 'pt', 'ja', 'ko', 'zh', 'ru', 'other'];

/** Lo que cambia de un juego de cartas a otro. */
export interface CardGame {
  readonly id: string;
  readonly version: number;
  /** Acabados en los que se imprime. */
  readonly finishes: readonly string[];
  /** Campos de la copia propios del juego. */
  readonly fields: readonly FieldDefinition[];
  /** Datos de la ficha propios del juego. */
  readonly facts: readonly FieldDefinition[];
}

/**
 * Tipo de colección de un juego de cartas (ADR 085). Una ficha es una carta de una expansión, con
 * su número; el idioma, el acabado, el estado y la gradación son de cada copia. Otro juego se
 * añade con su `CardGame` y su proveedor.
 */
export function cardCollectionType(game: CardGame): CollectionTypeDefinition {
  const prefix = `collectionTypes.${game.id}`;
  return {
    id: game.id,
    version: game.version,
    labelKey: `${prefix}.label`,
    kinds: [
      {
        kind: 'card',
        labelKey: 'collectionTypes.cards.kinds.card',
        condition: {
          components: [],
          defects: common.conditionOptions('defects', [
            'corner_wear',
            'edge_wear',
            'scratches',
            'crease',
            'bent',
            'stain',
            'handwriting',
            'water_damage',
            'tear',
            'off_center',
            'print_error',
          ]),
          grades: CARD_GRADES,
          professionalGrading: true,
        },
        fields: [
          common.choice('language', 'language', LANGUAGES),
          common.choice('finish', 'finish', game.finishes),
          ...game.fields,
          common.field('signed', 'boolean'),
          common.field('altered', 'boolean'),
          common.privateText('certificateNumber', 50),
        ],
      },
    ],
    work: {
      kind: 'card',
      facts: [
        common.fact('setName', 'text', { constraints: { maxLength: 200 } }),
        common.fact('setCode', 'text', { constraints: { maxLength: 40 } }),
        common.fact('collectorNumber', 'text', { constraints: { maxLength: 40 } }),
        common.fact('originalTitle', 'text', { constraints: { maxLength: 500 } }),
        ...game.facts,
        common.fact('artist', 'text', { constraints: { maxLength: 200 } }),
      ],
      subtitleFacts: ['setName', 'collectorNumber'],
      searchFilters: [
        common.searchFilter('set', 'text', { constraints: { maxLength: 60 } }),
        common.searchFilter('collectorNumber', 'text', { constraints: { maxLength: 20 } }),
      ],
      // Buscar «Pikachu» en el catálogo enseñaría solo los que ya tiene alguien.
      catalogMatch: 'identifier',
      groupings: ['setName'],
      searchLimit: 40,
      // Scryfall no permite recortar ni deformar las cartas.
      cover: { ratio: '63 / 88', crop: false },
    },
    // La mediana mezclaría cartas normales con brillantes y con gradadas.
    marketEstimate: false,
    customFieldTemplates: [
      common.template('favorite', 'boolean'),
      common.template('estimatedValue', 'money'),
      common.template('storage', 'text', { constraints: { maxLength: 100 } }),
      common.template('deck', 'text', { constraints: { maxLength: 100 } }),
    ],
  };
}
