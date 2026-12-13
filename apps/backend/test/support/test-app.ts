import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../../src/app.module.js';
import { configureApp, createFastifyAdapter } from '../../src/bootstrap/create-app.js';
import { loadConfig } from '../../src/config/env.schema.js';
import { PG_POOL } from '../../src/infrastructure/database/database.module.js';
import { REDIS } from '../../src/infrastructure/redis/redis.module.js';
import { HEALTH_INDICATORS, type HealthIndicator } from '../../src/modules/health/index.js';
import {
  ACCOUNT_MAILER,
  ACCOUNT_TOKEN_REPOSITORY,
  BREACHED_PASSWORD_CHECKER,
  PASSWORD_HASHER,
  REFRESH_SESSION_REPOSITORY,
  USER_REPOSITORY,
} from '../../src/modules/identity/index.js';
import { FakeHealthIndicator } from '../../src/modules/health/testing/fake-health-indicator.js';
import { FakeAccountMailer } from '../../src/modules/identity/testing/fake-account-mailer.js';
import { FakeBreachedPasswordChecker } from '../../src/modules/identity/testing/fake-breached-password-checker.js';
import { FakePasswordHasher } from '../../src/modules/identity/testing/fake-password-hasher.js';
import { InMemoryRefreshSessionRepository } from '../../src/modules/identity/testing/in-memory-refresh-session-repository.js';
import { InMemoryAccountTokenRepository } from '../../src/modules/identity/testing/in-memory-account-token-repository.js';
import { InMemoryUserRepository } from '../../src/modules/identity/testing/in-memory-user-repository.js';

export const testConfig = loadConfig({
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  CORS_ORIGINS: 'http://localhost:4200',
  BODY_LIMIT_BYTES: '4096',
  DATABASE_URL: 'postgres://test:test@localhost:5432/test',
  REDIS_URL: 'redis://localhost:6379',
  HIBP_ENABLED: 'false',
});

export interface TestAppOptions {
  readonly indicators?: HealthIndicator[];
}

/** Aplicación de test y los fakes que sustituyen a sus dependencias externas. */
export interface TestApp {
  readonly app: NestFastifyApplication;
  readonly users: InMemoryUserRepository;
  readonly accountTokens: InMemoryAccountTokenRepository;
  readonly mailer: FakeAccountMailer;
  readonly sessions: InMemoryRefreshSessionRepository;
  close(): Promise<void>;
}

/**
 * Arranca la aplicación completa con la configuración HTTP real, pero con las
 * dependencias externas sustituidas por fakes (sin red ni base de datos).
 */
export async function createTestApp(options: TestAppOptions = {}): Promise<TestApp> {
  const users = new InMemoryUserRepository();
  const accountTokens = new InMemoryAccountTokenRepository();
  const mailer = new FakeAccountMailer();
  const sessions = new InMemoryRefreshSessionRepository();

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.forRoot(testConfig)],
  })
    .overrideProvider(PG_POOL)
    .useValue({ end: () => Promise.resolve() })
    .overrideProvider(REDIS)
    .useValue({ disconnect: () => undefined })
    .overrideProvider(HEALTH_INDICATORS)
    .useValue(options.indicators ?? [new FakeHealthIndicator('database')])
    .overrideProvider(USER_REPOSITORY)
    .useValue(users)
    .overrideProvider(ACCOUNT_TOKEN_REPOSITORY)
    .useValue(accountTokens)
    .overrideProvider(REFRESH_SESSION_REPOSITORY)
    .useValue(sessions)
    .overrideProvider(ACCOUNT_MAILER)
    .useValue(mailer)
    .overrideProvider(PASSWORD_HASHER)
    .useValue(new FakePasswordHasher())
    .overrideProvider(BREACHED_PASSWORD_CHECKER)
    .useValue(new FakeBreachedPasswordChecker())
    .compile();

  const app = moduleRef.createNestApplication<NestFastifyApplication>(
    createFastifyAdapter(testConfig),
    { bufferLogs: true },
  );
  await configureApp(app, testConfig);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return { app, users, accountTokens, mailer, sessions, close: () => app.close() };
}
