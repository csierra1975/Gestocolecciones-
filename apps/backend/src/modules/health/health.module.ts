import { Module } from '@nestjs/common';
import type { Redis } from 'ioredis';
import type pg from 'pg';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import { PG_POOL } from '../../infrastructure/database/database.module.js';
import { REDIS } from '../../infrastructure/redis/redis.module.js';
import { CheckReadiness } from './application/check-readiness.use-case.js';
import { GetLiveness } from './application/get-liveness.use-case.js';
import { HEALTH_INDICATORS, type HealthIndicator } from './application/ports/health-indicator.js';
import { PostgresHealthIndicator } from './infrastructure/postgres-health-indicator.js';
import { RedisHealthIndicator } from './infrastructure/redis-health-indicator.js';
import { HealthController } from './interface/health.controller.js';

export const APP_VERSION = Symbol('AppVersion');

/** Composición del módulo: aquí (y solo aquí) se enchufan los adaptadores a los puertos. */
@Module({
  controllers: [HealthController],
  providers: [
    { provide: APP_VERSION, useValue: process.env['npm_package_version'] ?? '0.0.0' },
    {
      provide: HEALTH_INDICATORS,
      inject: [PG_POOL, REDIS],
      useFactory: (pool: pg.Pool, redis: Redis): HealthIndicator[] => [
        new PostgresHealthIndicator(pool),
        new RedisHealthIndicator(redis),
      ],
    },
    {
      provide: CheckReadiness,
      inject: [HEALTH_INDICATORS, CLOCK],
      useFactory: (indicators: HealthIndicator[], clock: Clock) =>
        new CheckReadiness(indicators, clock),
    },
    {
      provide: GetLiveness,
      inject: [APP_VERSION],
      useFactory: (version: string) => new GetLiveness(version),
    },
  ],
})
export class HealthModule {}
