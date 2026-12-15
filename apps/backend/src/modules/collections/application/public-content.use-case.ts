import type { Collection } from '../domain/collection.js';
import type { Item } from '../domain/item.js';
import type { CollectionRepository } from './ports/collection-repository.js';
import type { ItemReader } from './ports/item-reader.js';

export interface PublicContent {
  /** Colecciones públicas, pedidas o de los ítems pedidos (las de enlace no cuentan). */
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
    const items = await this.items.findVisibleByIds([...new Set(query.itemIds)]);
    // Un ítem es público solo si lo es su colección: se miran también las de los ítems.
    const collectionIds = new Set([...query.collectionIds, ...items.map((i) => i.collectionId)]);
    const collections = await this.collections.findPublicByIds([...collectionIds]);
    const publicIds = new Set(collections.map((c) => c.id));
    return { collections, items: items.filter((item) => publicIds.has(item.collectionId)) };
  }
}
