import { sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { inject } from 'vitest';
import type { Database } from '../../src/infrastructure/database/database.types.js';
import * as schema from '../../src/infrastructure/database/schema/index.js';

export interface TestDatabase {
  readonly db: Database;
  readonly pool: pg.Pool;
  /** Vacía todas las tablas de la aplicación (no la de migraciones). */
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
      if (rows.length > 0) {
        const tables = rows.map((row) => `"public"."${row.tablename}"`).join(', ');
        await db.execute(sql.raw(`truncate ${tables} restart identity cascade`));
      }
    },
    close: () => pool.end(),
  };
}
