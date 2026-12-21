import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { inject } from 'vitest';
import { AppModule } from '../../src/app.module.js';
import { configureApp, createFastifyAdapter } from '../../src/bootstrap/create-app.js';
import { loadConfig } from '../../src/config/env.schema.js';
import { CLOCK } from '../../src/shared-kernel/application/ports/clock.js';
import { FixedClock } from '../../src/shared-kernel/testing/fixed-clock.js';
import { ACCOUNT_MAILER, BREACHED_PASSWORD_CHECKER } from '../../src/modules/identity/index.js';
import { FakeAccountMailer } from '../../src/modules/identity/testing/fake-account-mailer.js';
import { FakeBreachedPasswordChecker } from '../../src/modules/identity/testing/fake-breached-password-checker.js';

/** Aplicación con PostgreSQL, Redis y Argon2id reales. */
export interface IntegrationApp {
  readonly app: NestFastifyApplication;
  /** Captura los emails para leer los enlaces de verificación y restablecimiento. */
  readonly mailer: FakeAccountMailer;
  /** Reloj de la aplicación. Empieza en la hora real porque jose verifica `exp` con ella. */
  readonly clock: FixedClock;
  close(): Promise<void>;
}

/**
 * Arranca la API completa contra los servicios de integration.global-setup.ts. Solo se
 * sustituyen lo que sale a Internet (emails y HIBP) y el reloj.
 */
export async function createIntegrationApp(): Promise<IntegrationApp> {
  const config = loadConfig({
    NODE_ENV: 'test',
    LOG_LEVEL: 'silent',
    CORS_ORIGINS: 'http://localhost:4200',
    DATABASE_URL: inject('databaseUrl'),
    REDIS_URL: inject('redisUrl'),
    HIBP_ENABLED: 'false',
    METADATA_REFRESH_ENABLED: 'false',
    EXCHANGE_RATES_ENABLED: 'false',
    COOKIE_SECURE: 'false',
  });
  const mailer = new FakeAccountMailer();
  const clock = new FixedClock(new Date());

  const moduleRef = await Test.createTestingModule({ imports: [AppModule.forRoot(config)] })
    .overrideProvider(ACCOUNT_MAILER)
    .useValue(mailer)
    .overrideProvider(BREACHED_PASSWORD_CHECKER)
    .useValue(new FakeBreachedPasswordChecker())
    .overrideProvider(CLOCK)
    .useValue(clock)
    .compile();

  const app = moduleRef.createNestApplication<NestFastifyApplication>(
    createFastifyAdapter(config),
    { bufferLogs: true },
  );
  await configureApp(app, config);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return { app, mailer, clock, close: () => app.close() };
}
