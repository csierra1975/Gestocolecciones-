import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { PlatformCatalog } from '../../application/ports/platform-catalog.js';
import { PLATFORM_TYPES, type Platform, type PlatformType } from '../../domain/platform.js';
import { platformExternalRefs, platforms, type PlatformRow } from './catalog.schema.js';

/** Catálogo de plataformas en PostgreSQL. */
export class DrizzlePlatformCatalog implements PlatformCatalog {
  constructor(private readonly db: Database) {}

  async list(): Promise<readonly Platform[]> {
    const rows = await this.db
      .select()
      .from(platforms)
      .orderBy(
        asc(platforms.manufacturer),
        sql`${platforms.generation} asc nulls last`,
        asc(platforms.name),
      );
    return rows.map(toPlatform);
  }

  async findById(id: string): Promise<Platform | null> {
    const [row] = await this.db.select().from(platforms).where(eq(platforms.id, id)).limit(1);
    return row ? toPlatform(row) : null;
  }

  async externalIdOf(provider: string, platformId: string): Promise<string | null> {
    const [row] = await this.db
      .select({ externalId: platformExternalRefs.externalId })
      .from(platformExternalRefs)
      .where(
        and(
          eq(platformExternalRefs.provider, provider),
          eq(platformExternalRefs.platformId, platformId),
        ),
      )
      .limit(1);
    return row?.externalId ?? null;
  }

  async idsFromExternal(
    provider: string,
    externalIds: readonly string[],
  ): Promise<readonly string[]> {
    if (externalIds.length === 0) return [];
    const rows = await this.db
      .select({
        platformId: platformExternalRefs.platformId,
        externalId: platformExternalRefs.externalId,
      })
      .from(platformExternalRefs)
      .where(
        and(
          eq(platformExternalRefs.provider, provider),
          inArray(platformExternalRefs.externalId, [...externalIds]),
        ),
      );
    // Mismo orden que los ids del proveedor.
    const byExternal = new Map(rows.map((row) => [row.externalId, row.platformId]));
    return externalIds.flatMap((id) => {
      const platformId = byExternal.get(id);
      return platformId ? [platformId] : [];
    });
  }
}

function toPlatform(row: PlatformRow): Platform {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    manufacturer: row.manufacturer,
    generation: row.generation,
    platformType: toPlatformType(row.platformType),
  };
}

function toPlatformType(value: string): PlatformType {
  // La restricción CHECK de la tabla garantiza el valor; esto protege el tipo.
  return (PLATFORM_TYPES as readonly string[]).includes(value) ? (value as PlatformType) : 'other';
}
