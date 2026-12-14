import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { inject } from 'vitest';
import type { Database } from '../../src/infrastructure/database/database.types.js';
import * as schema from '../../src/infrastructure/database/schema/index.js';

/** Tablas de referencia con datos sembrados por las migraciones: no se vacían. */
const REFERENCE_TABLES = new Set(['platforms', 'platform_external_refs']);

export interface TestDatabase {
  readonly db: Database;
  readonly pool: pg.Pool;
  /** Vacía las tablas de la aplicación (no la de migraciones ni las de referencia). */
  truncate(): Promise<void>;
  close(): Promise<void>;
}

/** Conexión a la base de datos de integración preparada por integration.global-setup.ts. */
export function connectTestDatabase(): TestDatabase {
  const pool = new pg.Pool({ connectionString: inject('databaseUrl'), max: 4 });
  const db = drizzle(pool, { schema });
  return {
    db,
    pool,
    async truncate() {
      const { rows } = await pool.query<{ tablename: string }>(
        "select tablename from pg_tables where schemaname = 'public'",
      );
      const owned = rows.filter((row) => !REFERENCE_TABLES.has(row.tablename));
      if (owned.length > 0) {
        const tables = owned.map((row) => `"public"."${row.tablename}"`).join(', ');
        await db.execute(sql.raw(`truncate ${tables} restart identity cascade`));
      }
    },
    close: () => pool.end(),
  };
}
