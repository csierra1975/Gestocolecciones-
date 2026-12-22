import { and, asc, eq, exists, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import { isUniqueViolation } from '../../../../infrastructure/database/pg-errors.js';
import type {
  CatalogEntryRepository,
  IdentifierSearch,
  TitleSearch,
} from '../../application/ports/catalog-entry-repository.js';
import { CatalogEntry } from '../../domain/catalog-entry.js';
import { workSummary, type WorkSummary } from '../../domain/work-summary.js';
import { catalogEntries, catalogIdentifiers, externalReferences } from './catalog.schema.js';

const REF_UNIQUE = 'external_references_provider_external_unique';

/** Fichas del catálogo en PostgreSQL (`catalog_entries` + `external_references`). */
export class DrizzleCatalogEntryRepository implements CatalogEntryRepository {
  constructor(private readonly db: Database) {}

  async findById(id: string): Promise<CatalogEntry | null> {
    const rows = await this.db.select().from(catalogEntries).where(eq(catalogEntries.id, id));
    const [entry] = await this.withReferences(rows);
    return entry ?? null;
  }

  async findSummaries(ids: readonly string[], facts: readonly string[]): Promise<WorkSummary[]> {
    const rows = await this.db
      .select({
        id: catalogEntries.id,
        coverUrl: sql<unknown>`${catalogEntries.data} -> 'coverUrl'`,
        releaseDate: sql<unknown>`${catalogEntries.data} -> 'releaseDate'`,
        releaseYear: sql<unknown>`${catalogEntries.data} -> 'releaseYear'`,
        provider: catalogEntries.providerPrimary,
        facts: sql<Record<string, unknown>>`(
          select coalesce(jsonb_object_agg(key, ${catalogEntries.data} -> key), '{}'::jsonb)
          from unnest(${sql.param([...facts])}::text[]) as key
        )`,
      })
      .from(catalogEntries)
      .where(sql`${catalogEntries.id} = any(${sql.param([...ids])}::uuid[])`);
    return rows.map(workSummary);
  }

  async findStale(before: Date, limit: number): Promise<CatalogEntry[]> {
    const rows = await this.db
      .select()
      .from(catalogEntries)
      .where(
        and(
          or(isNull(catalogEntries.fetchedAt), lt(catalogEntries.fetchedAt, before)),
          exists(
            this.db
              .select({ one: sql`1` })
              .from(externalReferences)
              .where(eq(externalReferences.catalogEntryId, catalogEntries.id)),
          ),
        ),
      )
      .orderBy(sql`${catalogEntries.fetchedAt} asc nulls first`, asc(catalogEntries.id))
      .limit(limit);
    return this.withReferences(rows);
  }

  async update(entry: CatalogEntry): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(catalogEntries)
        .set({
          title: entry.title,
          normalizedTitle: entry.normalizedTitle,
          data: entry.data,
          fetchedAt: entry.fetchedAt,
        })
        .where(eq(catalogEntries.id, entry.id));
      for (const ref of entry.externalRefs) {
        await tx
          .update(externalReferences)
          .set({ url: ref.url })
          .where(
            and(
              eq(externalReferences.catalogEntryId, entry.id),
              eq(externalReferences.provider, ref.provider),
            ),
          );
      }
      await tx.delete(catalogIdentifiers).where(eq(catalogIdentifiers.catalogEntryId, entry.id));
      await saveIdentifiers(tx, entry);
    });
  }

  async findByExternalRef(provider: string, externalId: string): Promise<CatalogEntry | null> {
    const [ref] = await this.db
      .select({ id: externalReferences.catalogEntryId })
      .from(externalReferences)
      .where(
        and(
          eq(externalReferences.provider, provider),
          eq(externalReferences.externalId, externalId),
        ),
      );
    return ref ? this.findById(ref.id) : null;
  }

  async searchByTitle(query: TitleSearch): Promise<CatalogEntry[]> {
    const title = query.normalizedTitle;
    const score = sql<number>`similarity(${catalogEntries.normalizedTitle}, ${title})`;
    const rows = await this.db
      .select()
      .from(catalogEntries)
      .where(
        and(
          eq(catalogEntries.typeId, query.typeId),
          // `%` aprovecha el índice trigram; el umbral propio filtra después.
          sql`${catalogEntries.normalizedTitle} % ${title}`,
          sql`${score} >= ${query.minSimilarity}`,
        ),
      )
      .orderBy(sql`${score} desc`, asc(catalogEntries.id))
      .limit(query.limit);
    return this.withReferences(rows);
  }

  async findByIdentifier(query: IdentifierSearch): Promise<CatalogEntry[]> {
    const rows = await this.db
      .select({ entry: catalogEntries })
      .from(catalogIdentifiers)
      .innerJoin(catalogEntries, eq(catalogEntries.id, catalogIdentifiers.catalogEntryId))
      .where(
        and(
          eq(catalogIdentifiers.scheme, query.scheme),
          eq(catalogIdentifiers.value, query.value),
          eq(catalogEntries.typeId, query.typeId),
        ),
      )
      .orderBy(asc(catalogEntries.id))
      .limit(query.limit);
    return this.withReferences(rows.map(({ entry }) => entry));
  }

  async insertOrGetExisting(entry: CatalogEntry): Promise<CatalogEntry> {
    try {
      await this.db.transaction(async (tx) => {
        await tx.insert(catalogEntries).values({
          id: entry.id,
          typeId: entry.typeId,
          kind: entry.kind,
          title: entry.title,
          normalizedTitle: entry.normalizedTitle,
          data: entry.data,
          fetchedAt: entry.fetchedAt,
          providerPrimary: entry.externalRefs[0]?.provider ?? null,
        });
        if (entry.externalRefs.length > 0) {
          await tx.insert(externalReferences).values(
            entry.externalRefs.map((ref) => ({
              catalogEntryId: entry.id,
              provider: ref.provider,
              externalId: ref.externalId,
              url: ref.url,
            })),
          );
        }
        await saveIdentifiers(tx, entry);
      });
      return entry;
    } catch (error) {
      // Otra petición importó la misma obra a la vez: gana la que llegó primero.
      const [ref] = entry.externalRefs;
      if (ref && isUniqueViolation(error, REF_UNIQUE)) {
        const existing = await this.findByExternalRef(ref.provider, ref.externalId);
        if (existing) return existing;
      }
      throw error;
    }
  }

  /** Une cada fila con sus referencias externas en una sola consulta. */
  private async withReferences(rows: CatalogEntryRow[]): Promise<CatalogEntry[]> {
    if (rows.length === 0) return [];
    const refs = await this.db
      .select()
      .from(externalReferences)
      .where(
        inArray(
          externalReferences.catalogEntryId,
          rows.map((row) => row.id),
        ),
      );
    return rows.map((row) =>
      CatalogEntry.restore({
        id: row.id,
        typeId: row.typeId,
        kind: row.kind,
        title: row.title,
        data: isRecord(row.data) ? row.data : {},
        externalRefs: refs
          .filter((ref) => ref.catalogEntryId === row.id)
          .map((ref) => ({ provider: ref.provider, externalId: ref.externalId, url: ref.url })),
        fetchedAt: row.fetchedAt,
      }),
    );
  }
}

async function saveIdentifiers(tx: Pick<Database, 'insert'>, entry: CatalogEntry): Promise<void> {
  if (entry.identifiers.length === 0) return;
  await tx
    .insert(catalogIdentifiers)
    .values(entry.identifiers.map((identifier) => ({ catalogEntryId: entry.id, ...identifier })));
}

type CatalogEntryRow = typeof catalogEntries.$inferSelect;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
