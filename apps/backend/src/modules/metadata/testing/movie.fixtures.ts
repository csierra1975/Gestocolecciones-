import type { ProviderWorkDetails } from '../domain/work-metadata.js';

/** Películas de ejemplo para tests y e2e (datos con la forma de TMDB, sin llamarlo). */
export const BLADE_RUNNER: ProviderWorkDetails = {
  provider: 'tmdb',
  externalId: '78',
  title: 'Blade Runner',
  releaseYear: 1982,
  coverUrl: 'https://image.tmdb.org/t/p/w342/63N9uy8nd9j7Eog2axPQ8lbr3Wj.jpg',
  sourceUrl: 'https://www.themoviedb.org/movie/78',
  summary: 'Los Ángeles, 2019. Deckard persigue a cuatro replicantes.',
  releaseDate: '1982-06-25',
  facts: {
    originalTitle: null,
    runtimeMinutes: 117,
    genres: ['Ciencia ficción', 'Drama'],
    directors: ['Ridley Scott'],
    cast: ['Harrison Ford', 'Rutger Hauer', 'Sean Young'],
  },
};

export const BLADE_RUNNER_2049: ProviderWorkDetails = {
  provider: 'tmdb',
  externalId: '335984',
  title: 'Blade Runner 2049',
  releaseYear: 2017,
  coverUrl: null,
  sourceUrl: 'https://www.themoviedb.org/movie/335984',
  summary: null,
  releaseDate: '2017-10-04',
  facts: {
    originalTitle: null,
    runtimeMinutes: 164,
    genres: ['Ciencia ficción'],
    directors: ['Denis Villeneuve'],
    cast: ['Ryan Gosling', 'Harrison Ford'],
  },
};

export const AMELIE: ProviderWorkDetails = {
  provider: 'tmdb',
  externalId: '194',
  title: 'Amélie',
  releaseYear: 2001,
  coverUrl: null,
  sourceUrl: 'https://www.themoviedb.org/movie/194',
  summary: null,
  releaseDate: '2001-04-25',
  facts: {
    originalTitle: 'Le Fabuleux Destin d’Amélie Poulain',
    runtimeMinutes: 122,
    genres: ['Comedia', 'Romance'],
    directors: ['Jean-Pierre Jeunet'],
    cast: ['Audrey Tautou'],
  },
};

export const MOVIE_FIXTURES: readonly ProviderWorkDetails[] = [
  BLADE_RUNNER,
  BLADE_RUNNER_2049,
  AMELIE,
];
