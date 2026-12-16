import pg from 'pg';
import { inject } from 'vitest';
import { ensureAppRole } from './app-role.js';

const databaseUrl = inject('databaseUrl');
const role = { user: 'gesto_app_test', password: "con 'comillas' y $$" };

function urlFor(user: string, password: string): string {
  const url = new URL(databaseUrl);
  url.username = encodeURIComponent(user);
  url.password = encodeURIComponent(password);
  return url.toString();
}

async function asAppRole<T>(password: string, run: (client: pg.Client) => Promise<T>): Promise<T> {
  const client = new pg.Client({ connectionString: urlFor(role.user, password) });
  await client.connect();
  try {
    return await run(client);
  } finally {
    await client.end();
  }
}

describe('ensureAppRole', () => {
  afterAll(async () => {
    const admin = new pg.Client({ connectionString: databaseUrl });
    await admin.connect();
    await admin.query(`DROP OWNED BY ${role.user}`);
    await admin.query(`DROP ROLE IF EXISTS ${role.user}`);
    await admin.end();
  });

  it('crea un rol que lee y escribe datos pero no cambia el esquema ni es superusuario', async () => {
    await ensureAppRole(databaseUrl, role);

    await asAppRole(role.password, async (client) => {
      const users = await client.query('SELECT count(*) FROM users');
      expect(users.rows).toHaveLength(1);
      const attributes = await client.query<{ rolsuper: boolean; rolcreatedb: boolean }>(
        'SELECT rolsuper, rolcreatedb FROM pg_roles WHERE rolname = current_user',
      );
      expect(attributes.rows[0]).toEqual({ rolsuper: false, rolcreatedb: false });
      await expect(client.query('CREATE TABLE intruder (id int)')).rejects.toThrow(
        /permission denied/,
      );
      await expect(client.query('DROP TABLE users')).rejects.toThrow(/must be owner/);
    });
  });

  it('es idempotente y aplica el cambio de contraseña', async () => {
    await ensureAppRole(databaseUrl, role);
    await ensureAppRole(databaseUrl, { ...role, password: 'otra-contraseña' });

    await asAppRole('otra-contraseña', async (client) => {
      const result = await client.query('SELECT 1 AS ok');
      expect(result.rows[0]).toEqual({ ok: 1 });
    });
    await expect(asAppRole(role.password, () => Promise.resolve())).rejects.toThrow();
  });

  it('se niega a degradar al propio rol propietario', async () => {
    const owner = new URL(databaseUrl).username;
    await expect(ensureAppRole(databaseUrl, { user: owner, password: 'x' })).rejects.toThrow(
      /distinto del propietario/,
    );
  });
});
