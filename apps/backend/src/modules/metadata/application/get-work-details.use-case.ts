import {
  NotFoundError,
  type ExternalServiceUnavailableError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { WorkDetails } from '../domain/work-metadata.js';
import type { LocalWorkCatalog } from './ports/local-work-catalog.js';
import type { WorkDescriber } from './work-describer.js';
import type { WorkProviderRegistry } from './work-provider-registry.js';

export interface GetWorkDetailsInput {
  readonly typeId: string;
  readonly provider: string;
  readonly externalId: string;
}

/**
 * Ficha de una obra de cualquier tipo para precargar el alta asistida (ADR 084). Si ya está en
 * nuestro catálogo compartido sale de ahí sin llamar al proveedor; el refresco periódico la
 * mantiene al día.
 */
export class GetWorkDetails {
  constructor(
    private readonly registry: WorkProviderRegistry,
    private readonly local: LocalWorkCatalog,
    private readonly describer: WorkDescriber,
  ) {}

  async execute({
    typeId,
    provider: providerId,
    externalId,
  }: GetWorkDetailsInput): Promise<
    Result<WorkDetails, NotFoundError | ExternalServiceUnavailableError>
  > {
    const chain = this.registry.chain(typeId);
    if (!chain) return err(new NotFoundError('metadata.type_unsupported'));
    const known = await this.local.details(typeId, providerId, externalId);
    if (known) return ok(this.describer.describe(typeId, known));
    const provider = chain.provider(providerId);
    if (!provider) return err(new NotFoundError('work_not_found'));
    const found = await provider.getDetails(externalId);
    if (!found.ok) return found;
    if (!found.value) return err(new NotFoundError('work_not_found'));
    return ok(this.describer.describe(typeId, found.value));
  }
}
