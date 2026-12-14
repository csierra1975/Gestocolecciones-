import { and, desc, eq } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { CurrencyCode } from '../../../../shared-kernel/domain/currency.js';
import type { CollectionRepository } from '../../application/ports/collection-repository.js';
import { Collection } from '../../domain/collection.js';
import { collections, type CollectionRow } from './collections.schema.js';

/** Colecciones en PostgreSQL. Todas las consultas filtran por `owner_id`. */
export class DrizzleCollectionRepository implements CollectionRepository {
  constructor(private readonly db: Database) {}

  async findOwned(id: string, ownerId: string): Promise<Collection | null> {
    const [row] = await this.db
      .select()
      .from(collections)
      .where(and(eq(collections.id, id), eq(collections.ownerId, ownerId)))
      .limit(1);
    return row ? toCollection(row) : null;
  }

  async listOwned(ownerId: string): Promise<readonly Collection[]> {
    const rows = await this.db
      .select()
      .from(collections)
      .where(eq(collections.ownerId, ownerId))
      .orderBy(desc(collections.createdAt), desc(collections.id));
    return rows.map(toCollection);
  }

  async insert(collection: Collection): Promise<void> {
    await this.db.insert(collections).values(toRow(collection));
  }

  async update(collection: Collection): Promise<boolean> {
    const { name, description, currency, customFields, version, updatedAt } = toRow(collection);
    const updated = await this.db
      .update(collections)
      .set({ name, description, currency, customFields, version, updatedAt })
      .where(
        and(
          eq(collections.id, collection.id),
          eq(collections.ownerId, collection.ownerId),
          eq(collections.version, collection.version - 1),
        ),
      )
      .returning({ id: collections.id });
    return updated.length === 1;
  }

  async deleteOwned(id: string, ownerId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(collections)
      .where(and(eq(collections.id, id), eq(collections.ownerId, ownerId)))
      .returning({ id: collections.id });
    return deleted.length === 1;
  }
}

function toRow(collection: Collection): Omit<CollectionRow, 'archivedAt'> {
  const props = collection.toProps();
  return { ...props, currency: props.currency, customFields: [...props.customFields] };
}

function toCollection(row: CollectionRow): Collection {
  return Collection.restore({
    id: row.id,
    ownerId: row.ownerId,
    typeId: row.typeId,
    typeVersion: row.typeVersion,
    name: row.name,
    description: row.description,
    // La restricción CHECK y el dominio garantizan un código ISO 4217 válido.
    currency: row.currency as CurrencyCode,
    customFields: row.customFields,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}
