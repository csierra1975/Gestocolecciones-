import { createTypeRegistry } from '../../type-system.module.js';
import { CARD_GRADES } from '../condition-scales.js';
import { MAGIC_CARDS_TYPE } from './magic-cards.js';
import { POKEMON_CARDS_TYPE } from './pokemon-cards.js';

const TYPES = [POKEMON_CARDS_TYPE, MAGIC_CARDS_TYPE];

describe('tipos de cartas (ADR 085)', () => {
  it('están registrados', () => {
    const registry = createTypeRegistry();
    for (const type of TYPES) expect(registry.find(type.id)).toBe(type);
  });

  it.each(TYPES)('$id usa la escala de las cartas y admite gradación profesional', ({ kinds }) => {
    expect(kinds.map(({ kind }) => kind)).toEqual(['card']);
    expect(kinds[0]?.condition).toMatchObject({
      components: [],
      grades: CARD_GRADES,
      professionalGrading: true,
    });
  });

  it.each(TYPES)('$id identifica la carta por expansión y número', (type) => {
    expect(type.marketEstimate).toBe(false);
    expect(type.work).toMatchObject({
      catalogMatch: 'identifier',
      subtitleFacts: ['setName', 'collectorNumber'],
      groupings: ['setName'],
      cover: { crop: false },
    });
  });

  it('cada juego tiene sus acabados y sus datos', () => {
    const [pokemon, magic] = TYPES.map((type) => ({
      finishes: type.kinds[0]?.fields.find(({ key }) => key === 'finish')?.options,
      facts: type.work?.facts.map(({ key }) => key),
    }));
    expect(pokemon?.finishes?.map(({ value }) => value)).toEqual(['normal', 'holo', 'reverse']);
    expect(pokemon?.facts).toEqual(expect.arrayContaining(['hp', 'pokemonTypes']));
    expect(magic?.finishes?.map(({ value }) => value)).toEqual(['nonfoil', 'foil', 'etched']);
    expect(magic?.facts).toEqual(expect.arrayContaining(['manaCost', 'colors']));
  });
});
