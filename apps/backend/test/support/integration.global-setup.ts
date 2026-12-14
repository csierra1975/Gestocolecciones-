import { PostgreSqlContainer, type StartedPostgreSqlContainer } from '@testcontainers/postgresql';
import { GenericContainer, Wait, type StartedTestContainer } from 'testcontainers';
import type { TestProject } from 'vitest/node';
import { runMigrations } from '../../src/infrastructure/database/run-migrations.js';

declare module 'vitest' {
  export interface ProvidedContext {
    databaseUrl: string;
    redisUrl: string;
  }
}

/**
 * Prepara PostgreSQL y Redis reales para los tests de integración: contenedores efímeros
 * con Testcontainers o, si se definen TEST_DATABASE_URL y TEST_REDIS_URL, servicios ya
 * levantados. Aplica las migraciones de drizzle/ antes de empezar.
 */
export default async function setup(project: TestProject): Promise<() => Promise<void>> {
  let container: StartedPostgreSqlContainer | undefined;
  let redisContainer: StartedTestContainer | undefined;
  let url = process.env['TEST_DATABASE_URL'];
  let redisUrl = process.env['TEST_REDIS_URL'];
  if (!url) {
    container = await new PostgreSqlContainer('postgres:17-alpine').start();
    url = container.getConnectionUri();
  }
  if (!redisUrl) {
    redisContainer = await new GenericContainer('redis:7-alpine')
      .withExposedPorts(6379)
      .withWaitStrategy(Wait.forLogMessage('Ready to accept connections'))
      .start();
    redisUrl = `redis://${redisContainer.getHost()}:${redisContainer.getMappedPort(6379)}`;
  }

  // El mismo migrador que usa el paso de despliegue (src/migrate.ts).
  await runMigrations(url, './drizzle');

  project.provide('databaseUrl', url);
  project.provide('redisUrl', redisUrl);
  return async () => {
    await container?.stop();
    await redisContainer?.stop();
  };
}
