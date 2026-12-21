import { z } from 'zod';

/**
 * Respuestas de TMDB (api.themoviedb.org/3, documentación en developer.themoviedb.org). Solo
 * los campos que se usan; el resto se ignora. Cualquier otra forma se trata como servicio no
 * disponible.
 */
const named = z.object({ name: z.string() });

export const tmdbSearchMovieSchema = z.object({
  id: z.number().int().positive(),
  title: z.string().min(1),
  original_title: z.string().nullish(),
  // TMDB manda "" cuando no conoce la fecha.
  release_date: z.string().nullish(),
  poster_path: z.string().nullish(),
});
export type TmdbSearchMovie = z.infer<typeof tmdbSearchMovieSchema>;

export const tmdbSearchResponseSchema = z.object({ results: z.array(tmdbSearchMovieSchema) });

export const tmdbMovieDetailsSchema = tmdbSearchMovieSchema.extend({
  overview: z.string().nullish(),
  runtime: z.number().int().nonnegative().nullish(),
  genres: z.array(named).nullish(),
  credits: z
    .object({
      cast: z.array(named.extend({ order: z.number().int().nullish() })).nullish(),
      crew: z.array(named.extend({ job: z.string().nullish() })).nullish(),
    })
    .nullish(),
});
export type TmdbMovieDetails = z.infer<typeof tmdbMovieDetailsSchema>;
