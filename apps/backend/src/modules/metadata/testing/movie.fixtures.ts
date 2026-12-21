import type { MovieDetails } from '../domain/movie-metadata.js';

/** Películas de ejemplo para tests y e2e (datos con la forma de TMDB, sin llamarlo). */
export const BLADE_RUNNER: MovieDetails = {
  provider: 'tmdb',
  externalId: '78',
  title: 'Blade Runner',
  originalTitle: null,
  releaseYear: 1982,
  posterUrl: 'https://image.tmdb.org/t/p/w342/63N9uy8nd9j7Eog2axPQ8lbr3Wj.jpg',
  sourceUrl: 'https://www.themoviedb.org/movie/78',
  summary: 'Los Ángeles, 2019. Deckard persigue a cuatro replicantes.',
  releaseDate: '1982-06-25',
  runtimeMinutes: 117,
  genres: ['Ciencia ficción', 'Drama'],
  directors: ['Ridley Scott'],
  cast: ['Harrison Ford', 'Rutger Hauer', 'Sean Young'],
};

export const BLADE_RUNNER_2049: MovieDetails = {
  provider: 'tmdb',
  externalId: '335984',
  title: 'Blade Runner 2049',
  originalTitle: null,
  releaseYear: 2017,
  posterUrl: null,
  sourceUrl: 'https://www.themoviedb.org/movie/335984',
  summary: null,
  releaseDate: '2017-10-04',
  runtimeMinutes: 164,
  genres: ['Ciencia ficción'],
  directors: ['Denis Villeneuve'],
  cast: ['Ryan Gosling', 'Harrison Ford'],
};

export const AMELIE: MovieDetails = {
  provider: 'tmdb',
  externalId: '194',
  title: 'Amélie',
  originalTitle: 'Le Fabuleux Destin d’Amélie Poulain',
  releaseYear: 2001,
  posterUrl: null,
  sourceUrl: 'https://www.themoviedb.org/movie/194',
  summary: null,
  releaseDate: '2001-04-25',
  runtimeMinutes: 122,
  genres: ['Comedia', 'Romance'],
  directors: ['Jean-Pierre Jeunet'],
  cast: ['Audrey Tautou'],
};

export const MOVIE_FIXTURES: readonly MovieDetails[] = [BLADE_RUNNER, BLADE_RUNNER_2049, AMELIE];
