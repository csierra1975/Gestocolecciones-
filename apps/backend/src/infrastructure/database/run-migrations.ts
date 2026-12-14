import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

/**
 * Aplica las migraciones SQL pendientes de `migrationsFolder` (las de `drizzle/`) con el
 * migrador de drizzle-orm: la misma tabla de control que `drizzle-kit migrate`, pero sin
 * herramientas de desarrollo, para poder ejecutarlo como paso aparte en producción.
 * Es idempotente: lo ya aplicado no se repite.
 */
export async function runMigrations(databaseUrl: string, migrationsFolder: string): Promise<void> {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
  try {
    await migrate(drizzle(pool), { migrationsFolder });
  } finally {
    await pool.end();
  }
}
