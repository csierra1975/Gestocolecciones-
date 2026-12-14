import {
  ValidationError,
  type FieldIssue,
  type NotFoundError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { FieldDefinition, GetCollectionType } from '../../type-system/index.js';
import { ITEM_STATUSES, type ItemStatus } from '../domain/item.js';
import {
  and,
  attributeContains,
  inCollection,
  ofKind,
  onPlatform,
  ownedBy,
  titleMatches,
  withStatus,
  type ItemCursor,
  type ItemSort,
  type ItemSpec,
} from '../domain/item-specification.js';
import { collectionNotFound } from './collection-errors.js';
import type { ItemPage, ItemReader } from './ports/item-reader.js';
import type { CollectionRepository } from './ports/collection-repository.js';

export const MAX_ATTRIBUTE_FILTERS = 10;
export const MAX_SEARCH_LENGTH = 100;

export interface ItemFilters {
  readonly kind?: string;
  readonly platformId?: string;
  readonly status?: string;
  readonly q?: string;
  /** Filtros por campos específicos: clave del campo y valor tal como llega en la URL. */
  readonly attributes?: Readonly<Record<string, string>>;
}

export interface ListItemsQuery {
  readonly userId: string;
  readonly collectionId: string;
  readonly filters: ItemFilters;
  readonly sort: ItemSort;
  readonly limit: number;
  readonly after?: ItemCursor;
}

type Parsed = { ok: true; value: unknown } | { ok: false; code: string };

/** Cómo se interpreta el texto de la URL según el tipo de dato del campo. */
const FILTER_PARSERS: Partial<
  Record<FieldDefinition['dataType'], (raw: string, field: FieldDefinition) => Parsed>
> = {
  text: (raw) => ({ ok: true, value: raw }),
  url: (raw) => ({ ok: true, value: raw }),
  platform: (raw) => ({ ok: true, value: raw }),
  date: (raw) => ({ ok: true, value: raw }),
  textList: (raw) => ({ ok: true, value: raw }),
  select: (raw, field) => option(raw, field),
  multiselect: (raw, field) => option(raw, field),
  boolean: (raw) =>
    raw === 'true' || raw === 'false'
      ? { ok: true, value: raw === 'true' }
      : { ok: false, code: 'invalid_value' },
  number: (raw) => numeric(raw),
  rating: (raw) => numeric(raw),
};

function option(raw: string, field: FieldDefinition): Parsed {
  return field.options?.some((o) => o.value === raw)
    ? { ok: true, value: raw }
    : { ok: false, code: 'invalid_value' };
}

function numeric(raw: string): Parsed {
  const value = Number(raw);
  return raw.trim() !== '' && Number.isFinite(value)
    ? { ok: true, value }
    : { ok: false, code: 'invalid_value' };
}

/**
 * Listado de ítems de una colección propia con filtros combinables, orden y paginación por
 * cursor. Las claves de atributos se validan contra el esquema del tipo antes de llegar al
 * repositorio, así que nunca se consulta una clave arbitraria del usuario.
 */
export class ListItems {
  constructor(
    private readonly collections: CollectionRepository,
    private readonly types: GetCollectionType,
    private readonly reader: ItemReader,
  ) {}

  async execute(query: ListItemsQuery): Promise<Result<ItemPage, NotFoundError | ValidationError>> {
    const collection = await this.collections.findOwned(query.collectionId, query.userId);
    if (!collection) return err(collectionNotFound());
    const type = this.types.execute({ typeId: collection.typeId });
    if (!type.ok) return err(collectionNotFound());

    const issues: FieldIssue[] = [];
    const specs: ItemSpec[] = [ownedBy(query.userId), inCollection(collection.id)];
    const { kind, platformId, status, q, attributes = {} } = query.filters;

    let fields = type.value.kinds.flatMap((k) => k.fields);
    if (kind !== undefined) {
      const definition = type.value.kinds.find((k) => k.kind === kind);
      if (definition) {
        fields = [...definition.fields];
        specs.push(ofKind(kind));
      } else {
        issues.push({ path: 'kind', code: 'unknown_item_kind' });
      }
    }
    if (platformId !== undefined) specs.push(onPlatform(platformId));
    if (status !== undefined) {
      if ((ITEM_STATUSES as readonly string[]).includes(status)) {
        specs.push(withStatus(status as ItemStatus));
      } else {
        issues.push({ path: 'status', code: 'invalid_value' });
      }
    }
    const text = q?.trim();
    if (text) {
      if (text.length > MAX_SEARCH_LENGTH) issues.push({ path: 'q', code: 'too_long' });
      else specs.push(titleMatches(text));
    }

    const entries = Object.entries(attributes);
    if (entries.length > MAX_ATTRIBUTE_FILTERS) {
      issues.push({ path: 'attr', code: 'too_many_filters' });
    }
    for (const [key, raw] of entries.slice(0, MAX_ATTRIBUTE_FILTERS)) {
      const field = fields.find((f) => f.key === key);
      const parser = field ? FILTER_PARSERS[field.dataType] : undefined;
      if (!field) {
        issues.push({ path: `attr.${key}`, code: 'unknown_field' });
      } else if (!parser) {
        issues.push({ path: `attr.${key}`, code: 'unsupported_filter' });
      } else {
        const parsed = parser(raw, field);
        if (parsed.ok) specs.push(attributeContains(key, parsed.value));
        else issues.push({ path: `attr.${key}`, code: parsed.code });
      }
    }
    if (issues.length > 0) return err(new ValidationError(issues));

    return ok(
      await this.reader.list(and(...specs), {
        sort: query.sort,
        limit: query.limit,
        ...(query.after ? { after: query.after } : {}),
      }),
    );
  }
}
