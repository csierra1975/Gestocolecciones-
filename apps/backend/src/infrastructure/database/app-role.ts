import pg from 'pg';

export interface AppRole {
  readonly user: string;
  readonly password: string;
}

const TABLE_PRIVILEGES = 'SELECT, INSERT, UPDATE, DELETE';
const SEQUENCE_PRIVILEGES = 'USAGE, SELECT, UPDATE';

/**
 * Crea o actualiza el rol con el que se conecta la API (ADR 068): puede iniciar sesión y leer y
 * escribir datos del esquema `public`, pero no es superusuario, no crea bases de datos ni roles
 * y no puede cambiar el esquema. Las migraciones siguen corriendo con el rol propietario.
 *
 * Es idempotente: el paso de migraciones lo ejecuta en cada despliegue, así los permisos
 * alcanzan también a las tablas nuevas y un cambio de contraseña se aplica sin tocar nada más.
 */
export async function ensureAppRole(databaseUrl: string, role: AppRole): Promise<void> {
  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const { rows } = await client.query<{ owner: string; database: string; exists: boolean }>(
      `SELECT current_user AS owner, current_database() AS database,
              EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1) AS exists`,
      [role.user],
    );
    const current = rows[0];
    if (!current) throw new Error('No se pudo leer el rol actual');
    if (current.owner === role.user) {
      throw new Error('El rol de la API debe ser distinto del propietario del esquema');
    }
    const name = pg.escapeIdentifier(role.user);
    const attributes = `LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS PASSWORD ${pg.escapeLiteral(role.password)}`;
    await client.query('BEGIN');
    await client.query(
      current.exists
        ? `ALTER ROLE ${name} WITH ${attributes}`
        : `CREATE ROLE ${name} WITH ${attributes}`,
    );
    await client.query(
      `GRANT CONNECT ON DATABASE ${pg.escapeIdentifier(current.database)} TO ${name}`,
    );
    await client.query(`GRANT USAGE ON SCHEMA public TO ${name}`);
    await client.query(`GRANT ${TABLE_PRIVILEGES} ON ALL TABLES IN SCHEMA public TO ${name}`);
    await client.query(`GRANT ${SEQUENCE_PRIVILEGES} ON ALL SEQUENCES IN SCHEMA public TO ${name}`);
    await client.query(
      `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ${TABLE_PRIVILEGES} ON TABLES TO ${name}`,
    );
    await client.query(
      `ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ${SEQUENCE_PRIVILEGES} ON SEQUENCES TO ${name}`,
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    await client.end();
  }
}
