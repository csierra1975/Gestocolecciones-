import {
  NotFoundError,
  type ExternalServiceUnavailableError,
  type ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { FieldDefinition, ValidateFieldValues } from '../../type-system/index.js';
import type { MetadataProviderId } from '../domain/game-metadata.js';
import type { ProviderWork, WorkCandidate } from '../domain/work-metadata.js';
import { readIdentifier } from '../domain/work-identifier.js';
import { WorkQuery } from '../domain/work-query.js';
import type { LocalWorkCatalog } from './ports/local-work-catalog.js';
import type { WorkDescriber } from './work-describer.js';
import type { WorkProviderRegistry } from './work-provider-registry.js';

export interface SearchWorksInput {
  readonly typeId: string;
  readonly text: string;
  /** Filtros del buscador tal como llegan en la URL; se validan con la definición del tipo. */
  readonly filters?: Readonly<Record<string, string>> | undefined;
  readonly limit?: number | undefined;
  /**
   * `false` (por defecto) busca primero en nuestro catálogo y solo pregunta al proveedor si
   * allí no hay nada; `true` va directo al proveedor («¿no está? buscar fuera»).
   */
  readonly skipCatalog?: boolean | undefined;
}

export interface WorkSearchResult {
  /** Proveedor que se cita (ADR 028): el de las fichas, salgan de donde salgan. */
  readonly provider: MetadataProviderId;
  /** `catalog`: obras que ya tiene alguien; `provider`: respuesta del proveedor. */
  readonly source: 'catalog' | 'provider';
  readonly items: readonly WorkCandidate[];
}

/**
 * Busca obras de cualquier tipo de colección para el alta asistida (ADR 084): primero en el
 * catálogo compartido (ADR 005), que no gasta cuota, y si no hay nada parecido, en los
 * proveedores del tipo. En los tipos donde el título no basta para dar con la obra
 * (`catalogMatch: 'identifier'`) el catálogo solo responde a un identificador exacto (ISBN).
 */
export class SearchWorks {
  constructor(
    private readonly registry: WorkProviderRegistry,
    private readonly local: LocalWorkCatalog,
    private readonly describer: WorkDescriber,
    private readonly validate: Pick<ValidateFieldValues, 'execute'>,
  ) {}

  async execute(
    input: SearchWorksInput,
  ): Promise<
    Result<WorkSearchResult, NotFoundError | ValidationError | ExternalServiceUnavailableError>
  > {
    const { typeId } = input;
    const chain = this.registry.chain(typeId);
    const definition = this.describer.definition(typeId);
    if (!chain || !definition) return err(new NotFoundError('metadata.type_unsupported'));

    const filters = this.validate.execute({
      fields: definition.searchFilters,
      values: parseFilters(definition.searchFilters, input.filters ?? {}),
      path: 'filter',
    });
    if (!filters.ok) return filters;
    // Un ISBN basta para dar con la obra: los filtros solo podrían esconderla.
    const identifier = readIdentifier(input.text, definition.identifiers ?? []);
    const query = WorkQuery.create({
      ...input,
      text: identifier?.value ?? input.text,
      limit: input.limit ?? definition.searchLimit,
      filters: identifier ? {} : filters.value,
    });
    if (!query.ok) return query;

    const describe = (work: ProviderWork) => this.describer.describe(typeId, work);
    if (!input.skipCatalog && (identifier || definition.catalogMatch === 'title')) {
      const known = identifier
        ? await this.local.findByIdentifier(typeId, identifier, query.value.limit)
        : await this.local.search(query.value);
      const provider = known[0]?.provider;
      if (provider !== undefined) {
        // Una sola atribución por respuesta: los del mismo proveedor que el más parecido.
        const items = known.filter((work) => work.provider === provider).map(describe);
        return ok({ provider, source: 'catalog', items });
      }
    }
    const found = await chain.search(query.value);
    if (!found.ok) return found;
    const { provider, items } = found.value;
    return ok({ provider, source: 'provider', items: items.map(describe) });
  }
}

/** En la URL todo es texto: los filtros numéricos se convierten y el resto lo decide el validador. */
function parseFilters(
  fields: readonly FieldDefinition[],
  values: Readonly<Record<string, string>>,
): Record<string, unknown> {
  const numeric = new Set(fields.filter((f) => f.dataType === 'number').map((f) => f.key));
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [
      key,
      numeric.has(key) && value.trim() !== '' ? Number(value) : value,
    ]),
  );
}
