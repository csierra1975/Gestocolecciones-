import { ValidationError, type NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { FindWorkSummaries, ListPlatforms, WorkSummary } from '../../catalog/index.js';
import type { CollectionTypeDefinition, GetCollectionType } from '../../type-system/index.js';
import type { Item } from '../domain/item.js';
import {
  arrangeItems,
  isStoredCursor,
  isStoredSort,
  type ArrangeableItem,
  type ItemArrangement,
  type ItemGroup,
} from '../domain/item-arrangement.js';
import type { ItemCursor, ItemSpec } from '../domain/item-specification.js';
import { collectionNotFound } from './collection-errors.js';
import { itemFiltersSpec, type ItemFilters } from './item-filters.js';
import type { CollectionRepository } from './ports/collection-repository.js';
import type { CurrencyConverter } from './ports/currency-converter.js';
import type { ItemOutline, ItemReader } from './ports/item-reader.js';

export interface BrowseItemsQuery extends ItemArrangement {
  readonly userId: string;
  readonly collectionId: string;
  readonly filters: ItemFilters;
  readonly limit: number;
  readonly after?: ItemCursor;
}

export interface BrowsedItem {
  readonly item: Item;
  readonly work: WorkSummary | null;
  /** Lo que distingue su obra de otra con el mismo título; lo decide el tipo de colección. */
  readonly subtitle: string | null;
  readonly group: string | null;
}

export interface BrowsedPage {
  readonly items: readonly BrowsedItem[];
  readonly groups: readonly ItemGroup[];
  readonly next: ItemCursor | null;
}

/** Un dato de la ficha como un solo texto: de una lista, el primero. */
const firstOf = (fact: string | readonly string[] | undefined): string | null =>
  [fact ?? []].flat()[0] ?? null;

const invalidCursor = () => new ValidationError([{ path: 'cursor', code: 'invalid_cursor' }]);

/**
 * La pantalla de una colección propia (ADR 076): los ítems con la portada y el año de su obra,
 * ordenados y, si se pide, agrupados. Por fecha o título pagina la base de datos. Por plataforma,
 * año, expansión, autor, estado o valor el orden depende de otros módulos: se coloca un esquema
 * ligero de la colección en el dominio y solo se traen completos los ítems de la página.
 */
export class BrowseItems {
  constructor(
    private readonly collections: CollectionRepository,
    private readonly types: GetCollectionType,
    private readonly reader: ItemReader,
    private readonly platforms: Pick<ListPlatforms, 'execute'>,
    private readonly works: Pick<FindWorkSummaries, 'execute'>,
    private readonly converter: CurrencyConverter,
  ) {}

  async execute(
    query: BrowseItemsQuery,
  ): Promise<Result<BrowsedPage, NotFoundError | ValidationError>> {
    const collection = await this.collections.findOwned(query.collectionId, query.userId);
    if (!collection) return err(collectionNotFound());
    const type = this.types.execute({ typeId: collection.typeId });
    if (!type.ok) return err(collectionNotFound());
    const spec = itemFiltersSpec(collection, type.value, query.filters);
    if (!spec.ok) return spec;

    const { sort, groupBy, limit, after } = query;
    const request = { limit, ...(after ? { after } : {}) };
    if (groupBy === null && isStoredSort(sort)) {
      if (after && !isStoredCursor(after, sort.field)) return err(invalidCursor());
      const page = await this.reader.list(spec.value, { sort, ...request });
      return ok({
        items: await this.withWorks(
          type.value,
          page.items.map((item) => ({ item, group: null })),
        ),
        groups: [],
        next: page.next,
      });
    }

    const outlines = await this.reader.outline(spec.value);
    const arranged = arrangeItems(
      await this.arrangeable(outlines, query, collection.currency),
      { sort, groupBy },
      request,
    );
    if (!arranged) return err(invalidCursor());
    return ok({
      items: await this.withWorks(type.value, await this.load(spec.value, arranged.entries)),
      groups: arranged.groups,
      next: arranged.next,
    });
  }

  /** Trae los ítems de la página en su orden; uno borrado entretanto simplemente no sale. */
  private async load(
    spec: ItemSpec,
    entries: readonly { id: string; group: string | null }[],
  ): Promise<{ item: Item; group: string | null }[]> {
    const found = await this.reader.findMany(
      spec,
      entries.map((entry) => entry.id),
    );
    const byId = new Map(found.map((item) => [item.id, item]));
    return entries.flatMap(({ id, group }) => {
      const item = byId.get(id);
      return item ? [{ item, group }] : [];
    });
  }

  private async withWorks(
    type: CollectionTypeDefinition,
    entries: readonly { item: Item; group: string | null }[],
  ): Promise<BrowsedItem[]> {
    const keys = type.work?.subtitleFacts ?? [];
    const works = await this.works.execute({
      ids: entries.flatMap(({ item }) => item.catalogEntryId ?? []),
      facts: keys,
    });
    return entries.map(({ item, group }) => {
      const work = works.get(item.catalogEntryId ?? '') ?? null;
      const subtitle =
        keys.flatMap((key) => [work?.facts[key] ?? []].flat().join(', ') || []).join(' · ') || null;
      return { item, group, work, subtitle };
    });
  }

  /** Completa cada ítem solo con los datos de otros módulos que este orden necesita. */
  private async arrangeable(
    outlines: readonly ItemOutline[],
    { sort, groupBy }: ItemArrangement,
    currency: string,
  ): Promise<ArrangeableItem[]> {
    const uses = (field: ItemArrangement['groupBy']) => sort.field === field || groupBy === field;
    const facts = (['setName', 'authors'] as const).filter(uses);
    const [platforms, works, values] = await Promise.all([
      uses('platform') ? this.platforms.execute() : [],
      uses('releaseYear') || facts.length > 0
        ? this.works.execute({
            ids: outlines.flatMap((o) => o.catalogEntryId ?? []),
            facts,
          })
        : new Map<string, WorkSummary>(),
      uses('value') ? this.valuesIn(currency, outlines) : new Map<string, number>(),
    ]);
    const names = new Map(platforms.map((p) => [p.id, p.name]));
    return outlines.map((outline) => {
      const name = names.get(outline.platformId ?? '');
      const work = works.get(outline.catalogEntryId ?? '');
      return {
        id: outline.id,
        title: outline.title,
        createdAt: outline.createdAt,
        updatedAt: outline.updatedAt,
        status: outline.status,
        platform: outline.platformId && name ? { id: outline.platformId, name } : null,
        releaseYear: work?.releaseYear ?? null,
        setName: firstOf(work?.facts['setName']),
        author: firstOf(work?.facts['authors']),
        valueMinor: values.get(outline.id) ?? null,
      };
    });
  }

  /**
   * Precio de cada ítem en la moneda de la colección. Los que ya están en ella no dependen de que
   * haya tipos de cambio; los de una moneda sin tipo se quedan sin valor.
   */
  private async valuesIn(
    currency: string,
    outlines: readonly ItemOutline[],
  ): Promise<Map<string, number>> {
    const values = new Map<string, number>();
    const foreign: { id: string; currency: string; amountMinor: number }[] = [];
    for (const { id, purchasePrice } of outlines) {
      if (!purchasePrice) continue;
      if (purchasePrice.currency === currency) values.set(id, purchasePrice.amountMinor);
      else foreign.push({ id, ...purchasePrice });
    }
    if (foreign.length === 0) return values;
    const conversion = await this.converter.convert(currency, foreign);
    foreign.forEach(({ id }, index) => {
      const amount = conversion?.amountsMinor[index];
      if (amount !== undefined && amount !== null) values.set(id, amount);
    });
    return values;
  }
}
