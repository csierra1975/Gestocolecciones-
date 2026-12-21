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
  FindCatalogEntryByExternalRef,
  FindPlatformExternalId,
  ListPlatforms,
  ListStaleCatalogEntries,
  RefreshCatalogEntry,
  ResolveExternalPlatforms,
  SearchCatalogEntries,
} from '../catalog/index.js';
import { GetGameDetails } from './application/get-game-details.use-case.js';
import { GetMovieDetails } from './application/get-movie-details.use-case.js';
import {
  gameSnapshotSource,
  GetWorkSnapshot,
  movieSnapshotSource,
} from './application/get-work-snapshot.use-case.js';
import {
  LOCAL_MOVIE_CATALOG,
  type LocalMovieCatalog,
} from './application/ports/local-movie-catalog.js';
import {
  MOVIE_METADATA_PROVIDER,
  type MovieMetadataProvider,
} from './application/ports/movie-metadata-provider.js';
import { SearchMovies } from './application/search-movies.use-case.js';
import type { MovieCandidate, MovieDetails } from './domain/movie-metadata.js';
import type { MovieQuery } from './domain/movie-query.js';
import { CatalogLocalMovies } from './infrastructure/catalog/catalog-local-movies.js';
import { TMDB_HOSTS, TmdbMovieProvider } from './infrastructure/tmdb/tmdb-movie-provider.js';
import { IdentifyGameFromCover } from './application/identify-game-from-cover.use-case.js';
import { IdentifyGameFromVoice } from './application/identify-game-from-voice.use-case.js';
import {
  SPEECH_TRANSCRIBER,
  type SpeechTranscriber,
} from './application/ports/speech-transcriber.js';
import {
  LOCAL_GAME_CATALOG,
  type LocalGameCatalog,
} from './application/ports/local-game-catalog.js';
import { PLATFORM_SLUGS, type PlatformSlugs } from './application/ports/platform-slugs.js';
import { TEXT_RECOGNIZER, type TextRecognizer } from './application/ports/text-recognizer.js';
import {
  METADATA_PROVIDER_CHAIN,
  MetadataProviderChain,
} from './application/metadata-provider-chain.js';
import type {
  MetadataProvider,
  ProviderCandidate,
  ProviderQuery,
} from './application/ports/metadata-provider.js';
import { PLATFORM_MAPPING, type PlatformMapping } from './application/ports/platform-mapping.js';
import {
  REFRESHABLE_CATALOG,
  type RefreshableCatalog,
} from './application/ports/refreshable-catalog.js';
import {
  gameRefreshSource,
  movieRefreshSource,
  RefreshCatalogEntries,
} from './application/refresh-catalog-entries.use-case.js';
import { SearchGames } from './application/search-games.use-case.js';
import { allowlistedFetch } from './infrastructure/http/allowlisted-fetch.js';
import { IGDB_HOSTS, IgdbMetadataProvider } from './infrastructure/igdb/igdb-metadata-provider.js';
import { TwitchAppToken } from './infrastructure/igdb/twitch-app-token.js';
import { CatalogLocalGames } from './infrastructure/catalog/catalog-local-games.js';
import { TesseractTextRecognizer } from './infrastructure/ocr/tesseract-text-recognizer.js';
import {
  OpenAiCompatibleSpeechTranscriber,
  UnconfiguredSpeechTranscriber,
} from './infrastructure/speech/openai-compatible-speech-transcriber.js';
import { CatalogRefreshScheduler } from './infrastructure/jobs/catalog-refresh-scheduler.js';
import { CachedMetadataProvider } from './infrastructure/resilience/cached-metadata-provider.js';
import { CircuitBreakerMetadataProvider } from './infrastructure/resilience/circuit-breaker-metadata-provider.js';
import { RedisKeyValueCache } from './infrastructure/resilience/key-value-cache.js';
import { RateLimitedMetadataProvider } from './infrastructure/resilience/rate-limited-metadata-provider.js';
import { RAWG_HOSTS, RawgMetadataProvider } from './infrastructure/rawg/rawg-metadata-provider.js';
import { RetryingMetadataProvider } from './infrastructure/resilience/retrying-metadata-provider.js';
import { UnconfiguredMetadataProvider } from './infrastructure/resilience/unconfigured-metadata-provider.js';
import { MetadataController } from './interface/metadata.controller.js';

const HTTP_TIMEOUT_MS = 5_000;
const HOUR_MS = 60 * 60 * 1000;
const MONTH_MS = 30 * 24 * HOUR_MS;

/** Token del planificador del refresco; `null` si está desactivado o no hay proveedor. */
export const CATALOG_REFRESH_SCHEDULER = Symbol('CatalogRefreshScheduler');

const hasProvider = (config: AppConfig): boolean =>
  (config.IGDB_CLIENT_ID !== undefined && config.IGDB_CLIENT_SECRET !== undefined) ||
  config.RAWG_API_KEY !== undefined ||
  config.TMDB_API_TOKEN !== undefined;

interface ProviderDeps {
  readonly config: AppConfig;
  readonly platforms: PlatformMapping;
  readonly limiter: RateLimiter;
  readonly redis: Redis;
  readonly clock: Clock;
}

/**
 * IGDB con sus decoradores. De dentro a fuera: límites de IGDB (4/s y 8 abiertas),
 * reintentos, circuit breaker y, por fuera, la caché, que evita todo lo demás cuando acierta.
 */
function igdbProvider(
  { config, platforms, limiter, redis, clock }: ProviderDeps,
  clientId: string,
  clientSecret: string,
): MetadataProvider {
  const http = allowlistedFetch(IGDB_HOSTS);
  const token = new TwitchAppToken(clientId, clientSecret, http, clock, HTTP_TIMEOUT_MS);
  const igdb = new IgdbMetadataProvider(http, token, platforms, {
    clientId,
    timeoutMs: HTTP_TIMEOUT_MS,
  });
  const limited = new RateLimitedMetadataProvider(igdb, limiter, {
    limit: 4,
    windowMs: 1_000,
    maxConcurrent: 8,
    maxWaitMs: 2_000,
  });
  return resilient(limited, { redis, clock, config });
}

/**
 * RAWG con sus decoradores: el presupuesto mensual (sin esperas: agotado, la cadena lo trata
 * como caído), reintentos, circuit breaker y caché.
 */
function rawgProvider(
  { config, platforms, limiter, redis, clock }: ProviderDeps,
  apiKey: string,
): MetadataProvider {
  const rawg = new RawgMetadataProvider(allowlistedFetch(RAWG_HOSTS), platforms, {
    apiKey,
    timeoutMs: HTTP_TIMEOUT_MS,
  });
  const budgeted = new RateLimitedMetadataProvider(rawg, limiter, {
    limit: config.RAWG_MONTHLY_BUDGET,
    windowMs: MONTH_MS,
    maxConcurrent: 4,
    maxWaitMs: 0,
  });
  return resilient(budgeted, { redis, clock, config });
}

/**
 * TMDB con los mismos decoradores (ADR 070). TMDB admite unas 40 peticiones por segundo; nos
 * quedamos en la mitad, compartida entre réplicas.
 */
function tmdbProvider(
  { config, limiter, redis, clock }: Omit<ProviderDeps, 'platforms'>,
  accessToken: string,
): MovieMetadataProvider {
  const tmdb = new TmdbMovieProvider(allowlistedFetch(TMDB_HOSTS), {
    accessToken,
    language: config.TMDB_LANGUAGE,
    timeoutMs: HTTP_TIMEOUT_MS,
  });
  const limited = new RateLimitedMetadataProvider(tmdb, limiter, {
    limit: 20,
    windowMs: 1_000,
    maxConcurrent: 8,
    maxWaitMs: 2_000,
  });
  return resilient(limited, { redis, clock, config });
}

function resilient<
  Q extends ProviderQuery,
  C extends ProviderCandidate,
  D extends ProviderCandidate,
>(
  inner: MetadataProvider<Q, C, D>,
  { redis, clock }: Pick<ProviderDeps, 'redis' | 'clock' | 'config'>,
): MetadataProvider<Q, C, D> {
  const retrying = new RetryingMetadataProvider(inner, [200, 600]);
  const breaker = new CircuitBreakerMetadataProvider(retrying, clock, {
    failureThreshold: 5,
    openMs: 30_000,
  });
  return new CachedMetadataProvider(breaker, new RedisKeyValueCache(redis), {
    searchSeconds: 6 * 3600,
    detailsSeconds: 24 * 3600,
  });
}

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
      provide: METADATA_PROVIDER_CHAIN,
      inject: [APP_CONFIG, PLATFORM_MAPPING, RATE_LIMITER, REDIS, CLOCK],
      useFactory: (
        config: AppConfig,
        platforms: PlatformMapping,
        limiter: RateLimiter,
        redis: Redis,
        clock: Clock,
      ): MetadataProviderChain => {
        const deps = { config, platforms, limiter, redis, clock };
        // Orden de consulta: IGDB y, de respaldo, RAWG (ADR 006). Solo los configurados.
        const providers: MetadataProvider[] = [];
        if (config.IGDB_CLIENT_ID && config.IGDB_CLIENT_SECRET) {
          providers.push(igdbProvider(deps, config.IGDB_CLIENT_ID, config.IGDB_CLIENT_SECRET));
        }
        if (config.RAWG_API_KEY) providers.push(rawgProvider(deps, config.RAWG_API_KEY));
        return new MetadataProviderChain(
          providers.length > 0 ? providers : [new UnconfiguredMetadataProvider()],
        );
      },
    },
    {
      provide: SearchGames,
      inject: [METADATA_PROVIDER_CHAIN, LOCAL_GAME_CATALOG],
      useFactory: (chain: MetadataProviderChain, local: LocalGameCatalog) =>
        new SearchGames(chain, local),
    },
    {
      provide: LOCAL_GAME_CATALOG,
      inject: [SearchCatalogEntries, FindCatalogEntryByExternalRef],
      useFactory: (search: SearchCatalogEntries, find: FindCatalogEntryByExternalRef) =>
        new CatalogLocalGames(search, find),
    },
    {
      provide: GetGameDetails,
      inject: [METADATA_PROVIDER_CHAIN, LOCAL_GAME_CATALOG],
      useFactory: (chain: MetadataProviderChain, local: LocalGameCatalog) =>
        new GetGameDetails(chain, local),
    },
    {
      provide: MOVIE_METADATA_PROVIDER,
      inject: [APP_CONFIG, RATE_LIMITER, REDIS, CLOCK],
      useFactory: (
        config: AppConfig,
        limiter: RateLimiter,
        redis: Redis,
        clock: Clock,
      ): MovieMetadataProvider =>
        config.TMDB_API_TOKEN
          ? tmdbProvider({ config, limiter, redis, clock }, config.TMDB_API_TOKEN)
          : new UnconfiguredMetadataProvider<MovieQuery, MovieCandidate, MovieDetails>(),
    },
    {
      provide: LOCAL_MOVIE_CATALOG,
      inject: [SearchCatalogEntries, FindCatalogEntryByExternalRef],
      useFactory: (search: SearchCatalogEntries, find: FindCatalogEntryByExternalRef) =>
        new CatalogLocalMovies(search, find),
    },
    {
      provide: SearchMovies,
      inject: [MOVIE_METADATA_PROVIDER, LOCAL_MOVIE_CATALOG],
      useFactory: (provider: MovieMetadataProvider, local: LocalMovieCatalog) =>
        new SearchMovies(provider, local),
    },
    {
      provide: GetMovieDetails,
      inject: [MOVIE_METADATA_PROVIDER, LOCAL_MOVIE_CATALOG],
      useFactory: (provider: MovieMetadataProvider, local: LocalMovieCatalog) =>
        new GetMovieDetails(provider, local),
    },
    {
      provide: GetWorkSnapshot,
      inject: [GetGameDetails, GetMovieDetails],
      useFactory: (games: GetGameDetails, movies: GetMovieDetails) =>
        // Tipos de colección con alta asistida. Un tipo nuevo registra aquí su fuente.
        new GetWorkSnapshot([gameSnapshotSource('videogames', games), movieSnapshotSource(movies)]),
    },
    {
      provide: TEXT_RECOGNIZER,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig): TextRecognizer =>
        new TesseractTextRecognizer({ timeoutMs: config.COVER_OCR_TIMEOUT_MS }),
    },
    {
      provide: PLATFORM_SLUGS,
      inject: [ListPlatforms],
      useFactory: (listPlatforms: ListPlatforms): PlatformSlugs => ({
        idOf: async (slug) =>
          (await listPlatforms.execute()).find((platform) => platform.slug === slug)?.id ?? null,
      }),
    },
    {
      provide: IdentifyGameFromCover,
      inject: [
        TEXT_RECOGNIZER,
        LOCAL_GAME_CATALOG,
        SearchGames,
        PLATFORM_SLUGS,
        RATE_LIMITER,
        APP_CONFIG,
      ],
      useFactory: (
        recognizer: TextRecognizer,
        local: LocalGameCatalog,
        searchGames: SearchGames,
        platforms: PlatformSlugs,
        limiter: RateLimiter,
        config: AppConfig,
      ) =>
        new IdentifyGameFromCover({
          recognizer,
          local,
          searchGames,
          platforms,
          limiter,
          scansPerDay: config.COVER_SCANS_PER_DAY,
        }),
    },
    {
      provide: SPEECH_TRANSCRIBER,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig): SpeechTranscriber =>
        config.SPEECH_API_URL
          ? new OpenAiCompatibleSpeechTranscriber(fetch, {
              baseUrl: config.SPEECH_API_URL,
              apiKey: config.SPEECH_API_KEY,
              model: config.SPEECH_MODEL,
              language: config.SPEECH_LANGUAGE,
              timeoutMs: config.SPEECH_TIMEOUT_MS,
            })
          : new UnconfiguredSpeechTranscriber(),
    },
    {
      provide: IdentifyGameFromVoice,
      inject: [SPEECH_TRANSCRIBER, SearchGames, PLATFORM_SLUGS, RATE_LIMITER, APP_CONFIG],
      useFactory: (
        transcriber: SpeechTranscriber,
        searchGames: SearchGames,
        platforms: PlatformSlugs,
        limiter: RateLimiter,
        config: AppConfig,
      ) =>
        new IdentifyGameFromVoice({
          transcriber,
          searchGames,
          platforms,
          limiter,
          notesPerDay: config.VOICE_NOTES_PER_DAY,
        }),
    },
    {
      provide: REFRESHABLE_CATALOG,
      inject: [ListStaleCatalogEntries, RefreshCatalogEntry],
      useFactory: (
        listStale: ListStaleCatalogEntries,
        refreshEntry: RefreshCatalogEntry,
      ): RefreshableCatalog => ({
        listStale: async (maxAgeDays, limit) =>
          (await listStale.execute({ maxAgeDays, limit })).map((entry) => ({
            id: entry.id,
            refs: entry.externalRefs,
          })),
        refresh: async (entryId, snapshot) => {
          // Si la ficha se borró entre medias no hay nada que refrescar.
          await refreshEntry.execute({ entryId, snapshot });
        },
      }),
    },
    {
      provide: RefreshCatalogEntries,
      inject: [REFRESHABLE_CATALOG, METADATA_PROVIDER_CHAIN, MOVIE_METADATA_PROVIDER, APP_CONFIG],
      useFactory: (
        catalog: RefreshableCatalog,
        chain: MetadataProviderChain,
        movies: MovieMetadataProvider,
        config: AppConfig,
      ) =>
        new RefreshCatalogEntries(
          catalog,
          [
            ...chain.ids.flatMap((id) => {
              const provider = chain.provider(id);
              return provider ? [gameRefreshSource(provider)] : [];
            }),
            movieRefreshSource(movies),
          ],
          {
            maxAgeDays: config.METADATA_REFRESH_MAX_AGE_DAYS,
            batchSize: config.METADATA_REFRESH_BATCH_SIZE,
          },
        ),
    },
    {
      provide: CATALOG_REFRESH_SCHEDULER,
      inject: [APP_CONFIG, RefreshCatalogEntries],
      useFactory: (config: AppConfig, refresh: RefreshCatalogEntries) =>
        config.METADATA_REFRESH_ENABLED && hasProvider(config)
          ? new CatalogRefreshScheduler(refresh, {
              redisUrl: config.REDIS_URL,
              intervalMs: config.METADATA_REFRESH_INTERVAL_HOURS * HOUR_MS,
            })
          : null,
    },
  ],
  exports: [GetGameDetails, SearchGames, GetWorkSnapshot],
})
export class MetadataModule {}
