import * as z from 'zod';
import type {
  CatalogEntry,
  FindCatalogEntryByExternalRef,
  SearchCatalogEntries,
} from '../../../catalog/index.js';
import type { LocalMovieCatalog } from '../../application/ports/local-movie-catalog.js';
import {
  MOVIES_TYPE_ID,
  toMovieCandidate,
  type MovieCandidate,
  type MovieDetails,
} from '../../domain/movie-metadata.js';

const strings = z.array(z.string()).catch([]);
/** Datos que guarda `movieCatalogDataOf`; lo que falte o no encaje se lee con defectos. */
const movieDataSchema = z.object({
  summary: z.string().nullable().catch(null),
  releaseDate: z.iso.date().nullable().catch(null),
  runtimeMinutes: z.number().int().positive().nullable().catch(null),
  genres: strings,
  directors: strings,
  cast: strings,
  originalTitle: z.string().nullable().catch(null),
  coverUrl: z.url().nullable().catch(null),
});

/**
 * Películas del catálogo compartido (módulo catalog) como fichas de metadatos: el mismo
 * formato que da el proveedor, citando al proveedor del que salieron los datos (ADR 069).
 */
export class CatalogLocalMovies implements LocalMovieCatalog {
  constructor(
    private readonly searchEntries: Pick<SearchCatalogEntries, 'execute'>,
    private readonly findEntry: Pick<FindCatalogEntryByExternalRef, 'execute'>,
  ) {}

  async search(
    title: string,
    year: number | null,
    limit: number,
  ): Promise<readonly MovieCandidate[]> {
    const entries = await this.searchEntries.execute({ typeId: MOVIES_TYPE_ID, title, limit });
    return entries
      .flatMap((entry) => {
        const ref = entry.externalRefs.find((candidate) => candidate.url !== null);
        const movie = ref ? toDetails(entry, ref.provider) : null;
        return movie ? [movie] : [];
      })
      .filter((movie) => year === null || movie.releaseYear === year)
      .map(toMovieCandidate);
  }

  async details(provider: string, externalId: string): Promise<MovieDetails | null> {
    const entry = await this.findEntry.execute({ provider, externalId });
    return entry && entry.typeId === MOVIES_TYPE_ID ? toDetails(entry, provider) : null;
  }
}

function toDetails(entry: CatalogEntry, provider: string): MovieDetails | null {
  const ref = entry.referenceFor(provider);
  // Sin página del proveedor no se puede citar: mejor preguntar al proveedor.
  if (!ref?.url) return null;
  const data = movieDataSchema.parse(entry.data);
  return {
    provider,
    externalId: ref.externalId,
    title: entry.title,
    originalTitle: data.originalTitle,
    releaseYear: data.releaseDate ? Number(data.releaseDate.slice(0, 4)) : null,
    posterUrl: data.coverUrl,
    sourceUrl: ref.url,
    summary: data.summary,
    releaseDate: data.releaseDate,
    runtimeMinutes: data.runtimeMinutes,
    genres: data.genres,
    directors: data.directors,
    cast: data.cast,
  };
}
