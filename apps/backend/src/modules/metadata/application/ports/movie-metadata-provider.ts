import type { MovieCandidate, MovieDetails } from '../../domain/movie-metadata.js';
import type { MovieQuery } from '../../domain/movie-query.js';
import type { MetadataProvider } from './metadata-provider.js';

/** Proveedor de metadatos de películas (TMDB): el mismo contrato que el de juegos. */
export type MovieMetadataProvider = MetadataProvider<MovieQuery, MovieCandidate, MovieDetails>;

export const MOVIE_METADATA_PROVIDER = Symbol('MovieMetadataProvider');
