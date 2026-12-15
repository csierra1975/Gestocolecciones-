import type { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { ListPlatforms } from '../../catalog/index.js';
import type { GetCollection, Item, ListItems } from '../../collections/index.js';
import type { GetCollectionType } from '../../type-system/index.js';
import { schemaOf } from '../application/import-schema-builder.js';
import type { ExportedCollection, ExportSource } from '../application/ports/export-source.js';
import type { ExportItem } from '../domain/row-writer.js';

const PAGE_SIZE = 200;

/** Colección que se exporta, sobre los casos de uso públicos de collections, type-system y catalog. */
export class CollectionsExportSource implements ExportSource {
  constructor(
    private readonly deps: {
      readonly getCollection: GetCollection;
      readonly getType: GetCollectionType;
      readonly listPlatforms: ListPlatforms;
      readonly listItems: ListItems;
    },
  ) {}

  async collection(
    collectionId: string,
    userId: string,
  ): Promise<Result<ExportedCollection, NotFoundError>> {
    const collection = await this.deps.getCollection.execute({ userId, collectionId });
    if (!collection.ok) return collection;
    const type = this.deps.getType.execute({ typeId: collection.value.typeId });
    if (!type.ok) return type;
    const platforms = await this.deps.listPlatforms.execute();
    return ok({
      name: collection.value.name,
      typeId: collection.value.typeId,
      schema: schemaOf(type.value, collection.value, platforms),
    });
  }

  /** Los ítems por orden de alta, página a página. */
  async *items(collectionId: string, userId: string): AsyncIterable<ExportItem> {
    let after: { value: string; id: string } | undefined;
    do {
      const page = await this.deps.listItems.execute({
        userId,
        collectionId,
        filters: {},
        sort: { field: 'createdAt', direction: 'asc' },
        limit: PAGE_SIZE,
        ...(after ? { after } : {}),
      });
      if (!page.ok) return;
      for (const item of page.value.items) yield toExportItem(item);
      after = page.value.next ?? undefined;
    } while (after);
  }
}

function toExportItem(item: Item): ExportItem {
  const details = item.details();
  return {
    kind: item.kind,
    title: details.title,
    platformId: item.platformId,
    status: details.status,
    quantity: details.quantity,
    conditionGrade: details.condition?.grade ?? null,
    acquiredAt: details.acquiredAt,
    purchasePrice: details.purchasePrice
      ? { amountMinor: details.purchasePrice.amountMinor, currency: details.purchasePrice.currency }
      : null,
    purchasePlace: details.purchasePlace,
    description: details.description,
    tags: details.tags,
    attributes: details.attributes,
    customValues: details.customValues,
  };
}
