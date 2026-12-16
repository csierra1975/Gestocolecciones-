import type { ItemReader } from './ports/item-reader.js';

/** Cuántos ítems ha catalogado una persona (sin la lista de deseos). Lo usa achievements. */
export class CountCataloguedItems {
  constructor(private readonly items: ItemReader) {}

  execute(query: { userId: string }): Promise<number> {
    return this.items.countCatalogued(query.userId);
  }
}
