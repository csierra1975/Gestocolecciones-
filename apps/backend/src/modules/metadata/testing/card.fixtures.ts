import type { ProviderWorkDetails } from '../domain/work-metadata.js';

const card = (externalId: string, setName: string, releaseDate: string): ProviderWorkDetails => {
  const [setCode = '', collectorNumber = ''] = externalId.split('-');
  return {
    provider: 'scryfall',
    externalId,
    title: 'Relámpago',
    releaseYear: Number(releaseDate.slice(0, 4)),
    coverUrl: `https://cards.scryfall.io/normal/front/${externalId}.jpg`,
    sourceUrl: `https://scryfall.com/card/${setCode}/${collectorNumber}`,
    summary: null,
    releaseDate,
    facts: {
      setName,
      setCode: setCode.toUpperCase(),
      collectorNumber,
      originalTitle: 'Lightning Bolt',
      rarity: 'uncommon',
      manaCost: '{R}',
      typeLine: 'Instantáneo',
      colors: ['R'],
      artist: 'Christopher Moeller',
    },
  };
};

/** Dos cartas distintas con el mismo nombre, para tests y e2e (con la forma de Scryfall). */
export const BOLT_2X2 = card('2x2-117', 'Double Masters 2022', '2022-07-08');
export const BOLT_STAR = card('sld-1410★', 'Secret Lair Drop', '2023-05-01');
export const CARD_FIXTURES: readonly ProviderWorkDetails[] = [BOLT_2X2, BOLT_STAR];
