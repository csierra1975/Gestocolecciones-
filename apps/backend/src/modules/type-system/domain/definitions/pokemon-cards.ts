import { cardCollectionType } from './cards.js';
import { fieldBuilders } from './field-builders.js';

const { fact, factList, field, shortText } = fieldBuilders('collectionTypes.pokemon_cards');

/** Tipo Cartas Pokémon, versión 1 (ADR 085). Las fichas salen de TCGdex. */
export const POKEMON_CARDS_TYPE = cardCollectionType({
  id: 'pokemon_cards',
  version: 1,
  finishes: ['normal', 'holo', 'reverse'],
  fields: [field('firstEdition', 'boolean'), shortText('stamp')],
  facts: [
    fact('rarity', 'text', { constraints: { maxLength: 100 } }),
    fact('cardCategory', 'text', { constraints: { maxLength: 100 } }),
    factList('pokemonTypes'),
    fact('hp', 'number', { constraints: { integer: true, min: 1 } }),
  ],
});
