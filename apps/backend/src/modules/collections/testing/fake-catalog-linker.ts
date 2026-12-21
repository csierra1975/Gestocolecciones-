import {
  ExternalServiceUnavailableError,
  NotFoundError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { CatalogLinker, CatalogLinkRequest } from '../application/ports/catalog-linker.js';

/** Enlace con el catálogo para tests: conoce `igdb:1972` y puede simular el proveedor caído. */
export class FakeCatalogLinker implements CatalogLinker {
  failing = false;
  readonly requests: CatalogLinkRequest[] = [];

  constructor(
    private readonly known: Readonly<Record<string, string>> = {
      'igdb:1972': '01940000-0000-7000-8000-00000000e001',
    },
  ) {}

  knows(provider: string): boolean {
    return Object.keys(this.known).some((ref) => ref.startsWith(`${provider}:`));
  }

  link(
    request: CatalogLinkRequest,
  ): Promise<Result<{ catalogEntryId: string }, NotFoundError | ExternalServiceUnavailableError>> {
    this.requests.push(request);
    if (this.failing)
      return Promise.resolve(err(new ExternalServiceUnavailableError(request.provider)));
    const catalogEntryId = this.known[`${request.provider}:${request.externalId}`];
    return Promise.resolve(
      catalogEntryId ? ok({ catalogEntryId }) : err(new NotFoundError('game_not_found')),
    );
  }
}
