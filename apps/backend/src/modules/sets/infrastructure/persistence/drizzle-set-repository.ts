import { and, count, desc, eq } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { SetRepository } from '../../application/ports/ports.js';
import { CollectionSet } from '../../domain/collection-set.js';
import { collectionSets, type CollectionSetRow } from './sets.schema.js';

export class DrizzleSetRepository implements SetRepository {
  constructor(private readonly db: Database) {}

  async insert(set: CollectionSet): Promise<void> {
    await this.db.insert(collectionSets).values(toRow(set));
  }

  async save(set: CollectionSet): Promise<void> {
    await this.db.update(collectionSets).set(toRow(set)).where(eq(collectionSets.id, set.id));
  }

  async findOwned(id: string, ownerId: string): Promise<CollectionSet | null> {
    const [row] = await this.db
      .select()
      .from(collectionSets)
      .where(and(eq(collectionSets.id, id), eq(collectionSets.ownerId, ownerId)));
    return row ? toSet(row) : null;
  }

  async listByOwner(ownerId: string): Promise<CollectionSet[]> {
    const rows = await this.db
      .select()
      .from(collectionSets)
      .where(eq(collectionSets.ownerId, ownerId))
      .orderBy(desc(collectionSets.createdAt), desc(collectionSets.id));
    return rows.map(toSet);
  }

  async countByOwner(ownerId: string): Promise<number> {
    const [row] = await this.db
      .select({ n: count() })
      .from(collectionSets)
      .where(eq(collectionSets.ownerId, ownerId));
    return row?.n ?? 0;
  }

  async deleteOwned(id: string, ownerId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(collectionSets)
      .where(and(eq(collectionSets.id, id), eq(collectionSets.ownerId, ownerId)))
      .returning({ id: collectionSets.id });
    return deleted.length === 1;
  }
}

function toRow(set: CollectionSet): CollectionSetRow {
  const p = set.toProps();
  return { ...p, entries: [...p.entries] };
}

function toSet(row: CollectionSetRow): CollectionSet {
  return CollectionSet.restore(row);
}
