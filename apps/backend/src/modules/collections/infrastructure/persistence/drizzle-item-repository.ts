import { and, asc, count, desc, eq, inArray, isNotNull, isNull, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import { Money } from '../../../../shared-kernel/domain/money.js';
import type {
  ItemOutline,
  ItemPage,
  ItemPageRequest,
  ItemReader,
  PurchaseSample,
} from '../../application/ports/item-reader.js';
import type { ItemRepository } from '../../application/ports/item-repository.js';
import type { ItemSortField, ItemSpec } from '../../domain/item-specification.js';
import {
  Item,
  ITEM_SOURCES,
  ITEM_STATUSES,
  type ItemSource,
  type ItemStatus,
} from '../../domain/item.js';
import { items, type ItemRow } from './collections.schema.js';

/**
 * Ítems en PostgreSQL. Todas las consultas filtran por colección y propietario, salvo las de
 * las vistas públicas, que solo devuelven ítems no ocultos.
 */
export class DrizzleItemRepository implements ItemRepository, ItemReader {
  constructor(private readonly db: Database) {}

  async findOwned(collectionId: string, itemId: string, ownerId: string): Promise<Item | null> {
    const [row] = await this.db
      .select()
      .from(items)
      .where(
        and(eq(items.id, itemId), eq(items.collectionId, collectionId), eq(items.ownerId, ownerId)),
      )
      .limit(1);
    return row ? toItem(row) : null;
  }

  async findById(itemId: string): Promise<Item | null> {
    const [row] = await this.db.select().from(items).where(eq(items.id, itemId)).limit(1);
    return row ? toItem(row) : null;
  }

  async insert(item: Item): Promise<void> {
    await this.db.insert(items).values(toRow(item));
  }

  async update(item: Item): Promise<boolean> {
    // Id, colección, propietario y fecha de alta no cambian: no se escriben.
    const { id, collectionId, ownerId, ...row } = toRow(item);
    const updated = await this.db
      .update(items)
      // La reserva no se toca al editar: solo la cambian reserve/release/handOver.
      .set({ ...row, createdAt: undefined, lockedBy: undefined })
      .where(
        and(
          eq(items.id, id),
          eq(items.collectionId, collectionId),
          eq(items.ownerId, ownerId),
          eq(items.version, item.version - 1),
        ),
      )
      .returning({ id: items.id });
    return updated.length === 1;
  }

  async list(spec: ItemSpec, page: ItemPageRequest): Promise<ItemPage> {
    const { field, direction } = page.sort;
    const sortColumn = SORT_COLUMNS[field];
    const conditions = [toSql(spec)];
    if (page.after) {
      const after = field === 'title' ? page.after.value : new Date(page.after.value);
      const op = direction === 'asc' ? sql`>` : sql`<`;
      conditions.push(sql`(${sortColumn}, ${items.id}) ${op} (${after}, ${page.after.id})`);
    }
    const order = direction === 'asc' ? asc : desc;
    const rows = await this.db
      .select()
      .from(items)
      .where(and(...conditions))
      .orderBy(order(sortColumn), order(items.id))
      .limit(page.limit + 1);
    const found = rows.slice(0, page.limit).map(toItem);
    const last = rows.length > page.limit ? rows[page.limit - 1] : undefined;
    return {
      items: found,
      next: last ? { value: cursorValue(last, field), id: last.id } : null,
    };
  }

  async outline(spec: ItemSpec): Promise<readonly ItemOutline[]> {
    const rows = await this.db
      .select({
        id: items.id,
        title: items.title,
        status: items.status,
        platformId: items.platformId,
        catalogEntryId: items.catalogEntryId,
        amountMinor: items.purchasePriceMinor,
        currency: items.purchaseCurrency,
        createdAt: items.createdAt,
        updatedAt: items.updatedAt,
      })
      .from(items)
      .where(toSql(spec));
    return rows.map(({ amountMinor, currency, status, ...row }) => ({
      ...row,
      status: oneOf(ITEM_STATUSES, status, 'owned') as ItemStatus,
      purchasePrice: amountMinor !== null && currency !== null ? { amountMinor, currency } : null,
    }));
  }

  async findMany(spec: ItemSpec, ids: readonly string[]): Promise<readonly Item[]> {
    if (ids.length === 0) return [];
    const rows = await this.db
      .select()
      .from(items)
      .where(and(inArray(items.id, [...ids]), toSql(spec)));
    return rows.map(toItem);
  }

  async findVisible(collectionId: string, itemId: string): Promise<Item | null> {
    const [row] = await this.db
      .select()
      .from(items)
      .where(
        and(eq(items.id, itemId), eq(items.collectionId, collectionId), eq(items.hidden, false)),
      )
      .limit(1);
    return row ? toItem(row) : null;
  }

  async findVisibleByIds(ids: readonly string[]): Promise<readonly Item[]> {
    if (ids.length === 0) return [];
    const rows = await this.db
      .select()
      .from(items)
      .where(and(inArray(items.id, [...ids]), eq(items.hidden, false)));
    return rows.map(toItem);
  }

  async countVisible(collectionIds: readonly string[]): Promise<ReadonlyMap<string, number>> {
    if (collectionIds.length === 0) return new Map();
    const rows = await this.db
      .select({ collectionId: items.collectionId, total: count() })
      .from(items)
      .where(and(inArray(items.collectionId, [...collectionIds]), eq(items.hidden, false)))
      .groupBy(items.collectionId);
    return new Map(rows.map((row) => [row.collectionId, row.total]));
  }

  async countCatalogued(ownerId: string): Promise<number> {
    const [row] = await this.db
      .select({ total: count() })
      .from(items)
      .where(and(eq(items.ownerId, ownerId), sql`${items.status} <> 'wishlist'`));
    return row?.total ?? 0;
  }

  async purchaseSamples(since: string): Promise<readonly PurchaseSample[]> {
    const rows = await this.db
      .select({
        catalogEntryId: items.catalogEntryId,
        platformId: items.platformId,
        ownerId: items.ownerId,
        amountMinor: items.purchasePriceMinor,
        currency: items.purchaseCurrency,
      })
      .from(items)
      .where(
        and(
          sql`${items.catalogEntryId} is not null`,
          sql`${items.purchasePriceMinor} is not null`,
          sql`${items.status} <> 'wishlist'`,
          sql`coalesce(${items.acquiredAt}, (${items.createdAt} at time zone 'UTC')::date) >= ${since}::date`,
        ),
      );
    return rows.flatMap((r) =>
      r.catalogEntryId && r.amountMinor !== null && r.currency
        ? [
            {
              catalogEntryId: r.catalogEntryId,
              platformId: r.platformId,
              ownerId: r.ownerId,
              amountMinor: r.amountMinor,
              currency: r.currency,
            },
          ]
        : [],
    );
  }

  async deleteOwned(collectionId: string, itemId: string, ownerId: string): Promise<boolean> {
    const deleted = await this.db
      .delete(items)
      .where(
        and(
          eq(items.id, itemId),
          eq(items.collectionId, collectionId),
          eq(items.ownerId, ownerId),
          isNull(items.lockedBy),
        ),
      )
      .returning({ id: items.id });
    return deleted.length === 1;
  }

  async reserve(itemId: string, ownerId: string, agreementId: string, now: Date): Promise<boolean> {
    const updated = await this.db
      .update(items)
      .set({ lockedBy: agreementId, version: sql`${items.version} + 1`, updatedAt: now })
      .where(
        and(
          eq(items.id, itemId),
          eq(items.ownerId, ownerId),
          eq(items.status, 'owned'),
          isNull(items.lockedBy),
        ),
      )
      .returning({ id: items.id });
    return updated.length === 1;
  }

  async release(itemId: string, agreementId: string, now: Date): Promise<boolean> {
    const updated = await this.db
      .update(items)
      .set({ lockedBy: null, version: sql`${items.version} + 1`, updatedAt: now })
      .where(and(eq(items.id, itemId), eq(items.lockedBy, agreementId)))
      .returning({ id: items.id });
    return updated.length === 1;
  }

  async handOver(itemId: string, agreementId: string, now: Date): Promise<boolean> {
    const updated = await this.db
      .update(items)
      .set({
        status: 'sold',
        lockedBy: null,
        version: sql`${items.version} + 1`,
        updatedAt: now,
      })
      .where(and(eq(items.id, itemId), eq(items.lockedBy, agreementId)))
      .returning({ id: items.id });
    return updated.length === 1;
  }

  async hasReserved(collectionId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: items.id })
      .from(items)
      .where(and(eq(items.collectionId, collectionId), isNotNull(items.lockedBy)))
      .limit(1);
    return row !== undefined;
  }
}

const SORT_COLUMNS: Record<ItemSortField, SQL> = {
  createdAt: sql`${items.createdAt}`,
  updatedAt: sql`${items.updatedAt}`,
  title: sql`lower(${items.title})`,
};

function cursorValue(row: ItemRow, field: ItemSortField): string {
  if (field === 'title') return row.title.toLowerCase();
  return (field === 'createdAt' ? row.createdAt : row.updatedAt).toISOString();
}

/** Traduce una especificación a SQL parametrizado (nunca se interpola texto del usuario). */
function toSql(spec: ItemSpec): SQL {
  switch (spec.type) {
    case 'and':
      return and(...spec.specs.map(toSql)) ?? sql`true`;
    case 'ownedBy':
      return eq(items.ownerId, spec.userId);
    case 'inCollection':
      return eq(items.collectionId, spec.collectionId);
    case 'ofKind':
      return eq(items.kind, spec.kind);
    case 'onPlatform':
      return eq(items.platformId, spec.platformId);
    case 'withStatus':
      return eq(items.status, spec.status);
    case 'notHidden':
      return eq(items.hidden, false);
    case 'titleMatches':
      return sql`f_unaccent(lower(${items.title})) like '%' || f_unaccent(lower(${escapeLike(spec.text)})) || '%'`;
    case 'attributeContains':
      return jsonbContains(items.attributes, spec.key, spec.value);
    case 'customValueContains':
      return jsonbContains(items.customValues, spec.key, spec.value);
  }
}

/**
 * Contención JSONB (usa el índice GIN): igualdad para valores y pertenencia para listas. La
 * clave y el valor van como parámetro JSON, nunca concatenados en el SQL.
 */
function jsonbContains(column: AnyPgColumn, key: string, value: unknown): SQL {
  const scalar = JSON.stringify({ [key]: value });
  const list = JSON.stringify({ [key]: [value] });
  return sql`(${column} @> ${scalar}::jsonb or ${column} @> ${list}::jsonb)`;
}

function escapeLike(text: string): string {
  return text.replace(/[\\%_]/g, (c) => `\\${c}`);
}

type ItemInsert = Omit<ItemRow, 'overrides'>;

function toRow(item: Item): ItemInsert {
  const p = item.toProps();
  return {
    id: p.id,
    collectionId: p.collectionId,
    ownerId: p.ownerId,
    kind: p.kind,
    title: p.title,
    description: p.description,
    status: p.status,
    quantity: p.quantity,
    condition: p.condition?.grade ?? null,
    conditionDetails: p.condition,
    acquiredAt: p.acquiredAt,
    tags: [...p.tags],
    catalogEntryId: p.catalogEntryId,
    platformId: p.platformId,
    source: p.source,
    attributes: { ...p.attributes },
    customValues: { ...p.customValues },
    purchasePriceMinor: p.purchasePrice?.amountMinor ?? null,
    purchaseCurrency: p.purchasePrice?.currency ?? null,
    purchasePlace: p.purchasePlace,
    hidden: p.hidden,
    lockedBy: p.lockedBy,
    version: p.version,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
  };
}

function toItem(row: ItemRow): Item {
  return Item.restore({
    id: row.id,
    collectionId: row.collectionId,
    ownerId: row.ownerId,
    kind: row.kind,
    title: row.title,
    description: row.description,
    status: oneOf(ITEM_STATUSES, row.status, 'owned') as ItemStatus,
    quantity: row.quantity,
    condition: row.conditionDetails ?? null,
    acquiredAt: row.acquiredAt,
    tags: row.tags,
    purchasePrice: toMoney(row.purchasePriceMinor, row.purchaseCurrency),
    purchasePlace: row.purchasePlace,
    hidden: row.hidden,
    attributes: row.attributes,
    customValues: row.customValues,
    platformId: row.platformId,
    catalogEntryId: row.catalogEntryId,
    source: oneOf(ITEM_SOURCES, row.source, 'manual') as ItemSource,
    lockedBy: row.lockedBy,
    version: row.version,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

/** Las restricciones CHECK garantizan los valores; esto protege los tipos. */
function oneOf(values: readonly string[], value: string, fallback: string): string {
  return values.includes(value) ? value : fallback;
}

function toMoney(amountMinor: number | null, currency: string | null): Money | null {
  if (amountMinor === null || currency === null) return null;
  const money = Money.of(amountMinor, currency);
  return money.ok ? money.value : null;
}
