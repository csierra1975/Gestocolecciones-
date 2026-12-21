import type { GameDetails } from '../domain/game-metadata.js';

const PS2_ID = '01940000-0000-7000-8000-000000000202';

/** Juegos de ejemplo del proveedor simulado (`fake`). */
export const SHADOW_OF_THE_COLOSSUS: GameDetails = {
  provider: 'fake',
  externalId: '1001',
  title: 'Shadow of the Colossus',
  releaseYear: 2005,
  platformIds: [PS2_ID],
  coverUrl: 'https://images.example.com/covers/1001.jpg',
  sourceUrl: 'https://metadata.example.com/games/shadow-of-the-colossus',
  summary: 'Un joven recorre una tierra prohibida para derrotar a dieciséis colosos.',
  releaseDate: '2005-10-18',
  genres: ['Aventura'],
  tags: ['Aventura', 'Fantasía', 'Un jugador', 'Tercera persona'],
  developers: ['Team Ico'],
  publishers: ['Sony Computer Entertainment'],
};

export const ICO: GameDetails = {
  provider: 'fake',
  externalId: '1002',
  title: 'Ico',
  releaseYear: 2001,
  platformIds: [PS2_ID],
  coverUrl: null,
  sourceUrl: 'https://metadata.example.com/games/ico',
  summary: null,
  releaseDate: '2001-09-24',
  genres: ['Aventura', 'Puzle'],
  tags: ['Aventura', 'Puzle', 'Un jugador'],
  developers: ['Team Ico'],
  publishers: ['Sony Computer Entertainment'],
};

export const GAME_FIXTURES: readonly GameDetails[] = [SHADOW_OF_THE_COLOSSUS, ICO];
