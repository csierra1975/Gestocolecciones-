import type {
  ExternalServiceUnavailableError,
  NotFoundError,
} from '../../../shared-kernel/domain/domain-error.js';
import { ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { ImportCatalogEntry } from '../../catalog/index.js';
import type { GetGameDetails } from '../../metadata/index.js';
import type { CatalogLinker, CatalogLinkRequest } from '../application/ports/catalog-linker.js';

/**
 * CatalogLinker con los módulos metadata (ficha del proveedor, normalmente ya en caché porque
 * la persona acaba de elegir el juego) y catalog (ficha compartida).
 */
export class MetadataCatalogLinker implements CatalogLinker {
  constructor(
    private readonly details: Pick<GetGameDetails, 'execute'>,
    private readonly importEntry: Pick<ImportCatalogEntry, 'execute'>,
  ) {}

  async link(
    request: CatalogLinkRequest,
  ): Promise<Result<{ catalogEntryId: string }, NotFoundError | ExternalServiceUnavailableError>> {
    const game = await this.details.execute({
      provider: request.provider,
      externalId: request.externalId,
    });
    if (!game.ok) return game;
    const { summary, releaseDate, genres, developers, publishers, coverUrl, platformIds } =
      game.value;
    const entry = await this.importEntry.execute({
      typeId: request.typeId,
      kind: request.kind,
      provider: game.value.provider,
      externalId: game.value.externalId,
      url: game.value.sourceUrl,
      title: game.value.title,
      data: { summary, releaseDate, genres, developers, publishers, coverUrl, platformIds },
    });
    return ok({ catalogEntryId: entry.id });
  }
}
