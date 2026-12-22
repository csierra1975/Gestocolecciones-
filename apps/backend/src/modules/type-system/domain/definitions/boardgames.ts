import type { CollectionTypeDefinition } from '../collection-type-definition.js';
import { fieldBuilders } from './field-builders.js';

const PREFIX = 'collectionTypes.boardgames';

const { field, choice, template, shortText, conditionOptions } = fieldBuilders(PREFIX);

const players = { integer: true, min: 1, max: 999 };

/**
 * Tipo Juegos de mesa, versión 1 (ADR 087). Solo tiene alta manual: sin `work` no hay buscador ni
 * ficha, así que los datos del juego (jugadores, duración, edad y editorial) se escriben en la
 * copia. Una fuente de búsqueda se añade declarando `work` con esas mismas claves en `facts`.
 */
export const BOARDGAMES_TYPE: CollectionTypeDefinition = {
  id: 'boardgames',
  version: 1,
  labelKey: `${PREFIX}.label`,
  kinds: [
    {
      kind: 'boardgame',
      labelKey: `${PREFIX}.kinds.boardgame`,
      condition: {
        components: conditionOptions('components', [
          'box',
          'board',
          'rulebook',
          'cards',
          'pieces',
          'insert',
        ]),
        defects: conditionOptions('defects', [
          'box_damaged',
          'corner_wear',
          'sun_fade',
          'missing_parts',
          'worn_cards',
          'warped_board',
          'handwriting',
          'price_sticker',
          'water_damage',
          'smoke_odor',
        ]),
      },
      fields: [
        field('minPlayers', 'number', { constraints: players }),
        field('maxPlayers', 'number', { constraints: players }),
        field('playingTime', 'number', { constraints: { integer: true, min: 1, max: 10_000 } }),
        field('minAge', 'number', { constraints: { integer: true, min: 0, max: 99 } }),
        shortText('publisher', 200),
        shortText('edition'),
        choice(
          'languages',
          'language',
          ['independent', 'es', 'en', 'fr', 'de', 'it', 'pt', 'ja', 'zh', 'ko', 'other'],
          { multiple: true },
        ),
        choice('completeness', 'completeness', ['complete', 'missing_pieces', 'unchecked']),
        field('sleeved', 'boolean'),
        field('ownedExpansions', 'textList', { constraints: { maxItems: 100, maxLength: 200 } }),
        shortText('barcode', 32),
        choice('playStatus', 'playStatus', ['not_played', 'learning', 'played']),
      ],
    },
  ],
  // Sin ficha no hay con qué comparar precios.
  marketEstimate: false,
  customFieldTemplates: [
    template('timesPlayed', 'number', { constraints: { integer: true, min: 0, max: 10_000 } }),
    template('favorite', 'boolean'),
    template('personalRating', 'rating'),
    template('estimatedValue', 'money'),
    template('shelfLocation', 'text', { constraints: { maxLength: 100 } }),
    template('lentTo', 'text', { constraints: { maxLength: 100 } }),
  ],
};
