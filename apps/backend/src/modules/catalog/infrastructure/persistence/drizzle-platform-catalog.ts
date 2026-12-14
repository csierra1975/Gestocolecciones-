import { asc, eq, sql } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { PlatformCatalog } from '../../application/ports/platform-catalog.js';
import { PLATFORM_TYPES, type Platform, type PlatformType } from '../../domain/platform.js';
import { platforms, type PlatformRow } from './catalog.schema.js';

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
