import { Global, Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import type { Redis } from 'ioredis';
import { APP_CONFIG, type AppConfig } from '../../config/env.schema.js';
import { RATE_LIMITER } from '../../shared-kernel/application/ports/rate-limiter.js';
import {
  GLOBAL_RATE_LIMIT,
  RateLimitGuard,
  UserRateLimitInterceptor,
} from '../../shared-kernel/interface/http/rate-limit.js';
import { REDIS } from '../redis/redis.module.js';
import { RedisRateLimiter } from './redis-rate-limiter.js';

/**
 * Rate limiting compartido entre instancias (Redis). Se importa antes que los módulos de
 * negocio para que su guard corra primero, antes incluso de validar el token.
 */
@Global()
@Module({
  providers: [
    {
      provide: RATE_LIMITER,
      inject: [REDIS],
      useFactory: (redis: Redis) => new RedisRateLimiter(redis),
    },
    {
      provide: GLOBAL_RATE_LIMIT,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        limit: config.RATE_LIMIT_GLOBAL_PER_MINUTE,
        windowSeconds: 60,
      }),
    },
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_INTERCEPTOR, useClass: UserRateLimitInterceptor },
  ],
  exports: [RATE_LIMITER],
})
export class RateLimitModule {}
