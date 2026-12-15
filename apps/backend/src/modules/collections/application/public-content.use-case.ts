import type { Collection } from '../domain/collection.js';
import type { Item } from '../domain/item.js';
import type { CollectionRepository } from './ports/collection-repository.js';
import type { ItemReader } from './ports/item-reader.js';

export interface PublicContent {
  /** Colecciones públicas (las de enlace no cuentan: no salen en el portal). */
  readonly collections: readonly Collection[];
  /** Ítems no ocultos de esas colecciones públicas. */
  readonly items: readonly Item[];
}

/**
 * Resuelve qué parte de un conjunto de colecciones e ítems es pública ahora mismo, para el
 * portal y el feed (ADR 037). Lo que dejó de ser público desaparece sin más.
 */
export class FindPublicContent {
  constructor(
    private readonly collections: CollectionRepository,
    private readonly items: ItemReader,
  ) {}

  async execute(query: {
    collectionIds: readonly string[];
    itemIds: readonly string[];
  }): Promise<PublicContent> {
    const [collections, items] = await Promise.all([
      this.collections.findPublicByIds([...new Set(query.collectionIds)]),
      this.items.findVisibleByIds([...new Set(query.itemIds)]),
    ]);
    const publicIds = new Set(collections.map((c) => c.id));
    return { collections, items: items.filter((item) => publicIds.has(item.collectionId)) };
  }
}
