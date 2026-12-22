import { cardCollectionType } from './cards.js';
import { fieldBuilders } from './field-builders.js';

const { fact, factChoice } = fieldBuilders('collectionTypes.magic_cards');

/** Tipo Cartas Magic, versión 1 (ADR 085). Las fichas salen de Scryfall. */
export const MAGIC_CARDS_TYPE = cardCollectionType({
  id: 'magic_cards',
  version: 1,
  finishes: ['nonfoil', 'foil', 'etched'],
  fields: [],
  facts: [
    factChoice('rarity', 'rarity', ['common', 'uncommon', 'rare', 'mythic', 'special', 'bonus']),
    fact('manaCost', 'text', { constraints: { maxLength: 100 } }),
    fact('typeLine', 'text', { constraints: { maxLength: 300 } }),
    factChoice('colors', 'color', ['W', 'U', 'B', 'R', 'G'], { multiple: true }),
  ],
});
