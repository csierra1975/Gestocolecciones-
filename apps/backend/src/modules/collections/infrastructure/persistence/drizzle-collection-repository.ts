import { and, desc, eq, inArray, or } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { CurrencyCode } from '../../../../shared-kernel/domain/currency.js';
import type { CollectionRepository } from '../../application/ports/collection-repository.js';
import {
  Collection,
  COLLECTION_VISIBILITIES,
  type CollectionVisibility,
} from '../../domain/collection.js';
import { defaultFieldPublic } from '../../domain/custom-field.js';
import { collections, type CollectionRow } from './collections.schema.js';

/**
 * Colecciones en PostgreSQL. Todas las consultas filtran por `owner_id`, salvo las de las
 * vistas públicas, que filtran por visibilidad.
 */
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

  async findShared(ref: string): Promise<Collection | null> {
    const [row] = await this.db
      .select()
      .from(collections)
      .where(
        or(
          and(
            eq(collections.shareId, ref),
            inArray(collections.visibility, ['unlisted', 'public']),
          ),
          and(eq(collections.id, ref), eq(collections.visibility, 'public')),
        ),
      )
      .limit(1);
    return row ? toCollection(row) : null;
  }

  async listPublicByOwner(ownerId: string): Promise<readonly Collection[]> {
    const rows = await this.db
      .select()
      .from(collections)
      .where(and(eq(collections.ownerId, ownerId), eq(collections.visibility, 'public')))
      .orderBy(desc(collections.publishedAt), desc(collections.id));
    return rows.map(toCollection);
  }

  async findPublicByIds(ids: readonly string[]): Promise<readonly Collection[]> {
    if (ids.length === 0) return [];
    const rows = await this.db
      .select()
      .from(collections)
      .where(and(inArray(collections.id, [...ids]), eq(collections.visibility, 'public')));
    return rows.map(toCollection);
  }

  async insert(collection: Collection): Promise<void> {
    await this.db.insert(collections).values(toRow(collection));
  }

  async update(collection: Collection): Promise<boolean> {
    const {
      name,
      description,
      currency,
      customFields,
      visibility,
      shareId,
      publishedAt,
      version,
      updatedAt,
    } = toRow(collection);
    const updated = await this.db
      .update(collections)
      .set({
        name,
        description,
        currency,
        customFields,
        visibility,
        shareId,
        publishedAt,
        version,
        updatedAt,
      })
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
    customFields: row.customFields.map((field) => ({
      ...field,
      public: field.public ?? defaultFieldPublic(field.dataType),
    })),
    visibility: oneOfVisibility(row.visibility),
    shareId: row.shareId,
    publishedAt: row.publishedAt,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

/** La restricción CHECK garantiza el valor; esto protege el tipo. */
function oneOfVisibility(value: string): CollectionVisibility {
  return (COLLECTION_VISIBILITIES as readonly string[]).includes(value)
    ? (value as CollectionVisibility)
    : 'private';
}
