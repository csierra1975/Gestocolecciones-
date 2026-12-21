import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { MovieDetails } from '../api/generated/models/movie-details';
import type { MovieSearchResult } from '../api/generated/models/movie-search-result';
import { MetadataService } from '../api/generated/services/metadata.service';

export type MovieCandidate = MovieSearchResult['items'][number];
export type { MovieDetails, MovieSearchResult };

/** Metadatos de películas (TMDB), siempre a través del backend (ADR 069). */
@Injectable({ providedIn: 'root' })
export class MovieMetadataApi {
  private readonly metadata = inject(MetadataService);

  /**
   * Busca primero en el catálogo compartido y, si no hay nada, en TMDB. Con `skipCatalog`
   * va directo a TMDB («¿no está la tuya?»).
   */
  search(text: string, year: number | null, skipCatalog = false): Observable<MovieSearchResult> {
    return this.metadata.searchMovies({
      text,
      ...(year ? { year } : {}),
      ...(skipCatalog ? { skipCatalog: 'true' as const } : {}),
    });
  }

  details(provider: string, externalId: string): Observable<MovieDetails> {
    return this.metadata.getMovieDetails({ provider, externalId });
  }
}
