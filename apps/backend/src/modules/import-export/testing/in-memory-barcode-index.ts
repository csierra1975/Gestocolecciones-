import type { BarcodeIndex, BarcodeMapping } from '../application/ports/barcode-index.js';

export class InMemoryBarcodeIndex implements BarcodeIndex {
  private readonly mappings = new Map<string, BarcodeMapping>();

  find(barcode: string): Promise<BarcodeMapping | null> {
    return Promise.resolve(this.mappings.get(barcode) ?? null);
  }

  remember(mapping: BarcodeMapping): Promise<void> {
    this.mappings.set(mapping.barcode, { ...mapping });
    return Promise.resolve();
  }
}
