import type {
  ExternalServiceUnavailableError,
  NotFoundError,
} from '../../../shared-kernel/domain/domain-error.js';
import { ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { ImportCatalogEntry } from '../../catalog/index.js';
import { PROVIDER_IDS, type GetWorkSnapshot } from '../../metadata/index.js';
import type { CatalogLinker, CatalogLinkRequest } from '../application/ports/catalog-linker.js';

/**
 * CatalogLinker con los módulos metadata (ficha del proveedor según el tipo de la colección,
 * normalmente ya en caché porque la persona acaba de elegir la obra) y catalog (ficha
 * compartida).
 */
export class MetadataCatalogLinker implements CatalogLinker {
  constructor(
    private readonly snapshots: Pick<GetWorkSnapshot, 'execute'>,
    private readonly importEntry: Pick<ImportCatalogEntry, 'execute'>,
  ) {}

  knows(provider: string): boolean {
    return PROVIDER_IDS.has(provider);
  }

  async link(
    request: CatalogLinkRequest,
  ): Promise<Result<{ catalogEntryId: string }, NotFoundError | ExternalServiceUnavailableError>> {
    const work = await this.snapshots.execute({
      typeId: request.typeId,
      provider: request.provider,
      externalId: request.externalId,
    });
    if (!work.ok) return work;
    const entry = await this.importEntry.execute({
      typeId: request.typeId,
      kind: request.kind,
      provider: work.value.provider,
      externalId: work.value.externalId,
      url: work.value.url,
      title: work.value.title,
      data: work.value.data,
    });
    return ok({ catalogEntryId: entry.id });
  }
}
