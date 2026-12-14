import { and, eq } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import { isUniqueViolation } from '../../../../infrastructure/database/pg-errors.js';
import type { CatalogEntryRepository } from '../../application/ports/catalog-entry-repository.js';
import { CatalogEntry } from '../../domain/catalog-entry.js';
import { catalogEntries, externalReferences } from './catalog.schema.js';

const REF_UNIQUE = 'external_references_provider_external_unique';

/** Fichas del catálogo en PostgreSQL (`catalog_entries` + `external_references`). */
export class DrizzleCatalogEntryRepository implements CatalogEntryRepository {
  constructor(private readonly db: Database) {}

  async findById(id: string): Promise<CatalogEntry | null> {
    const [row] = await this.db.select().from(catalogEntries).where(eq(catalogEntries.id, id));
    if (!row) return null;
    const refs = await this.db
      .select()
      .from(externalReferences)
      .where(eq(externalReferences.catalogEntryId, id));
    return CatalogEntry.restore({
      id: row.id,
      typeId: row.typeId,
      kind: row.kind,
      title: row.title,
      data: isRecord(row.data) ? row.data : {},
      externalRefs: refs.map((ref) => ({
        provider: ref.provider,
        externalId: ref.externalId,
        url: ref.url,
      })),
      fetchedAt: row.fetchedAt,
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
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
