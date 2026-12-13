import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../../src/app.module.js';
import { configureApp, createFastifyAdapter } from '../../src/bootstrap/create-app.js';
import { loadConfig } from '../../src/config/env.schema.js';
import { PG_POOL } from '../../src/infrastructure/database/database.module.js';
import { REDIS } from '../../src/infrastructure/redis/redis.module.js';
import { HEALTH_INDICATORS, type HealthIndicator } from '../../src/modules/health/index.js';

export const testConfig = loadConfig({
  NODE_ENV: 'test',
  LOG_LEVEL: 'silent',
  CORS_ORIGINS: 'http://localhost:4200',
  BODY_LIMIT_BYTES: '1024',
  DATABASE_URL: 'postgres://test:test@localhost:5432/test',
  REDIS_URL: 'redis://localhost:6379',
});

/**
 * Arranca la aplicación completa con la configuración HTTP real, pero con las
 * dependencias externas sustituidas por fakes (sin red ni base de datos).
 */
export async function createTestApp(
  indicators: HealthIndicator[],
): Promise<NestFastifyApplication> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.forRoot(testConfig)],
  })
    .overrideProvider(PG_POOL)
    .useValue({ end: () => Promise.resolve() })
    .overrideProvider(REDIS)
    .useValue({ disconnect: () => undefined })
    .overrideProvider(HEALTH_INDICATORS)
    .useValue(indicators)
    .compile();

  const app = moduleRef.createNestApplication<NestFastifyApplication>(
    createFastifyAdapter(testConfig),
    { bufferLogs: true },
  );
  await configureApp(app, testConfig);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return app;
}
