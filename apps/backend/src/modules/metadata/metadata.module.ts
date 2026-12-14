import { Module } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { APP_CONFIG, type AppConfig } from '../../config/env.schema.js';
import { REDIS } from '../../infrastructure/redis/redis.module.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import {
  RATE_LIMITER,
  type RateLimiter,
} from '../../shared-kernel/application/ports/rate-limiter.js';
import {
  CatalogModule,
  FindPlatformExternalId,
  ResolveExternalPlatforms,
} from '../catalog/index.js';
import { GetGameDetails } from './application/get-game-details.use-case.js';
import { METADATA_PROVIDER, type MetadataProvider } from './application/ports/metadata-provider.js';
import { PLATFORM_MAPPING, type PlatformMapping } from './application/ports/platform-mapping.js';
import { SearchGames } from './application/search-games.use-case.js';
import { allowlistedFetch } from './infrastructure/http/allowlisted-fetch.js';
import { IGDB_HOSTS, IgdbMetadataProvider } from './infrastructure/igdb/igdb-metadata-provider.js';
import { TwitchAppToken } from './infrastructure/igdb/twitch-app-token.js';
import { CachedMetadataProvider } from './infrastructure/resilience/cached-metadata-provider.js';
import { CircuitBreakerMetadataProvider } from './infrastructure/resilience/circuit-breaker-metadata-provider.js';
import { RedisKeyValueCache } from './infrastructure/resilience/key-value-cache.js';
import { RateLimitedMetadataProvider } from './infrastructure/resilience/rate-limited-metadata-provider.js';
import { RetryingMetadataProvider } from './infrastructure/resilience/retrying-metadata-provider.js';
import { UnconfiguredMetadataProvider } from './infrastructure/resilience/unconfigured-metadata-provider.js';
import { MetadataController } from './interface/metadata.controller.js';

const HTTP_TIMEOUT_MS = 5_000;

@Module({
  imports: [CatalogModule],
  controllers: [MetadataController],
  providers: [
    {
      provide: PLATFORM_MAPPING,
      inject: [FindPlatformExternalId, ResolveExternalPlatforms],
      useFactory: (
        toExternal: FindPlatformExternalId,
        toInternal: ResolveExternalPlatforms,
      ): PlatformMapping => ({
        toExternal: (provider, platformId) => toExternal.execute(provider, platformId),
        toInternal: (provider, externalIds) => toInternal.execute(provider, externalIds),
      }),
    },
    {
      provide: METADATA_PROVIDER,
      inject: [APP_CONFIG, PLATFORM_MAPPING, RATE_LIMITER, REDIS, CLOCK],
      useFactory: (
        config: AppConfig,
        platforms: PlatformMapping,
        limiter: RateLimiter,
        redis: Redis,
        clock: Clock,
      ): MetadataProvider => {
        if (!config.IGDB_CLIENT_ID || !config.IGDB_CLIENT_SECRET) {
          return new UnconfiguredMetadataProvider();
        }
        const http = allowlistedFetch(IGDB_HOSTS);
        const token = new TwitchAppToken(
          config.IGDB_CLIENT_ID,
          config.IGDB_CLIENT_SECRET,
          http,
          clock,
          HTTP_TIMEOUT_MS,
        );
        const igdb = new IgdbMetadataProvider(http, token, platforms, {
          clientId: config.IGDB_CLIENT_ID,
          timeoutMs: HTTP_TIMEOUT_MS,
        });
        // De dentro a fuera: límites de IGDB (4/s y 8 abiertas), reintentos, circuit
        // breaker y, por fuera, la caché, que evita todo lo demás cuando acierta (ADR 028).
        const limited = new RateLimitedMetadataProvider(igdb, limiter, {
          limit: 4,
          windowMs: 1_000,
          maxConcurrent: 8,
          maxWaitMs: 2_000,
        });
        const retrying = new RetryingMetadataProvider(limited, [200, 600]);
        const breaker = new CircuitBreakerMetadataProvider(retrying, clock, {
          failureThreshold: 5,
          openMs: 30_000,
        });
        return new CachedMetadataProvider(breaker, new RedisKeyValueCache(redis), {
          searchSeconds: 6 * 3600,
          detailsSeconds: 24 * 3600,
        });
      },
    },
    {
      provide: SearchGames,
      inject: [METADATA_PROVIDER],
      useFactory: (provider: MetadataProvider) => new SearchGames(provider),
    },
    {
      provide: GetGameDetails,
      inject: [METADATA_PROVIDER],
      useFactory: (provider: MetadataProvider) => new GetGameDetails(provider),
    },
  ],
  exports: [GetGameDetails],
})
export class MetadataModule {}
