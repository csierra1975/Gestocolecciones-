import {
  NotFoundError,
  type ExternalServiceUnavailableError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { MovieDetails } from '../domain/movie-metadata.js';
import type { LocalMovieCatalog } from './ports/local-movie-catalog.js';
import type { MovieMetadataProvider } from './ports/movie-metadata-provider.js';

export interface GetMovieDetailsInput {
  readonly provider: string;
  readonly externalId: string;
}

/**
 * Ficha de una película para precargar el alta asistida. Si ya está en nuestro catálogo
 * compartido sale de ahí sin llamar al proveedor; el refresco periódico la mantiene al día.
 */
export class GetMovieDetails {
  constructor(
    private readonly provider: MovieMetadataProvider,
    private readonly local: LocalMovieCatalog,
  ) {}

  async execute(
    input: GetMovieDetailsInput,
  ): Promise<Result<MovieDetails, NotFoundError | ExternalServiceUnavailableError>> {
    const known = await this.local.details(input.provider, input.externalId);
    if (known) return ok(known);
    if (input.provider !== this.provider.id) return err(new NotFoundError('movie_not_found'));
    const found = await this.provider.getDetails(input.externalId);
    if (!found.ok) return found;
    return found.value ? ok(found.value) : err(new NotFoundError('movie_not_found'));
  }
}
