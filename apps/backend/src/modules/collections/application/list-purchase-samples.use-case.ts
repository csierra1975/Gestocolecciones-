import type { ItemReader, PurchaseSample } from './ports/item-reader.js';

/**
 * Lo pagado por ítems ligados al catálogo, para que valuation estime el valor de mercado
 * (ADR 062). Nunca sale tal cual: valuation solo publica medianas de varias personas.
 */
export class ListPurchaseSamples {
  constructor(private readonly items: ItemReader) {}

  execute(query: { since: string }): Promise<readonly PurchaseSample[]> {
    return this.items.purchaseSamples(query.since);
  }
}
