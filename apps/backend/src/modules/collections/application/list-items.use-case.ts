import type { NotFoundError, ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { GetCollectionType } from '../../type-system/index.js';
import type { ItemCursor, ItemSort } from '../domain/item-specification.js';
import { collectionNotFound } from './collection-errors.js';
import { itemFiltersSpec, type ItemFilters } from './item-filters.js';
import type { ItemPage, ItemReader } from './ports/item-reader.js';
import type { CollectionRepository } from './ports/collection-repository.js';

export interface ListItemsQuery {
  readonly userId: string;
  readonly collectionId: string;
  readonly filters: ItemFilters;
  readonly sort: ItemSort;
  readonly limit: number;
  readonly after?: ItemCursor;
}

/**
 * Ítems de una colección propia con filtros combinables, orden y paginación por cursor. Es la
 * lectura que usan otros módulos; la pantalla de la colección usa `BrowseItems`.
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
    const spec = itemFiltersSpec(collection, type.value, query.filters);
    if (!spec.ok) return spec;
    return ok(
      await this.reader.list(spec.value, {
        sort: query.sort,
        limit: query.limit,
        ...(query.after ? { after: query.after } : {}),
      }),
    );
  }
}
