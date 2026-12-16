import { eq } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { BarcodeIndex, BarcodeMapping } from '../../application/ports/barcode-index.js';
import { barcodeMappings } from './import-export.schema.js';

/** Índice de códigos de barras en PostgreSQL; la primera identificación se conserva. */
export class DrizzleBarcodeIndex implements BarcodeIndex {
  constructor(private readonly db: Database) {}

  async find(barcode: string): Promise<BarcodeMapping | null> {
    const [row] = await this.db
      .select()
      .from(barcodeMappings)
      .where(eq(barcodeMappings.barcode, barcode));
    return row
      ? {
          barcode: row.barcode,
          provider: row.provider,
          externalId: row.externalId,
          title: row.title,
          platformId: row.platformId,
        }
      : null;
  }

  async remember(mapping: BarcodeMapping, now: Date): Promise<BarcodeMapping> {
    await this.db
      .insert(barcodeMappings)
      .values({ ...mapping, updatedAt: now })
      .onConflictDoNothing({ target: barcodeMappings.barcode });
    return (await this.find(mapping.barcode)) ?? mapping;
  }
}
