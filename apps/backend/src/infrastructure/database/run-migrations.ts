import { drizzle } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import pg from 'pg';

const MIGRATIONS_LOCK = 'gestocolecciones:migrations';

/**
 * Aplica las migraciones SQL pendientes de `migrationsFolder` (las de `drizzle/`) con el
 * migrador de drizzle-orm: la misma tabla de control que `drizzle-kit migrate`, pero sin
 * herramientas de desarrollo, para poder ejecutarlo como paso aparte en producción.
 * Es idempotente: lo ya aplicado no se repite. Un bloqueo de PostgreSQL pone en fila las
 * ejecuciones simultáneas (en desarrollo, `docker compose up` y `dev:backend`), porque el migrador
 * de drizzle-orm no se protege de ellas.
 */
export async function runMigrations(databaseUrl: string, migrationsFolder: string): Promise<void> {
  // El bloqueo es de la sesión: se toma y se migra en la misma conexión, y al cerrarla se libera.
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query('SELECT pg_advisory_lock(hashtext($1))', [MIGRATIONS_LOCK]);
    await migrate(drizzle(client), { migrationsFolder });
  } finally {
    await client.end();
  }
}
