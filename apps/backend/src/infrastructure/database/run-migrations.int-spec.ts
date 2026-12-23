import { readFileSync } from 'node:fs';
import pg from 'pg';
import { inject } from 'vitest';
import { runMigrations } from './run-migrations.js';

const adminUrl = inject('databaseUrl');
const database = 'run_migrations_test';
const journal = JSON.parse(readFileSync('./drizzle/meta/_journal.json', 'utf8')) as {
  entries: unknown[];
};

function databaseUrl(): string {
  const url = new URL(adminUrl);
  url.pathname = `/${database}`;
  return url.toString();
}

async function query<T extends pg.QueryResultRow>(url: string, sql: string): Promise<T[]> {
  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    return (await client.query<T>(sql)).rows;
  } finally {
    await client.end();
  }
}

async function appliedMigrations(): Promise<number> {
  const rows = await query<{ total: number }>(
    databaseUrl(),
    'SELECT count(*)::int AS total FROM drizzle.__drizzle_migrations',
  );
  return rows[0]?.total ?? 0;
}

describe('runMigrations', () => {
  beforeEach(async () => {
    await query(adminUrl, `DROP DATABASE IF EXISTS ${database}`);
    await query(adminUrl, `CREATE DATABASE ${database}`);
  });

  afterAll(async () => {
    await query(adminUrl, `DROP DATABASE IF EXISTS ${database}`);
  });

  it('pone en fila las ejecuciones simultáneas: cada migración se aplica una sola vez', async () => {
    await Promise.all([1, 2, 3].map(() => runMigrations(databaseUrl(), './drizzle')));

    expect(await appliedMigrations()).toBe(journal.entries.length);
  });

  it('no repite nada si la base ya está al día', async () => {
    await runMigrations(databaseUrl(), './drizzle');
    await runMigrations(databaseUrl(), './drizzle');

    expect(await appliedMigrations()).toBe(journal.entries.length);
  });
});
