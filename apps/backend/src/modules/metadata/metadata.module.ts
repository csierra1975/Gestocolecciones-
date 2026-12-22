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
  FindCatalogEntriesByIdentifier,
  FindCatalogEntryByExternalRef,
  FindPlatformExternalId,
  ListPlatforms,
  ListStaleCatalogEntries,
  RefreshCatalogEntry,
  ResolveExternalPlatforms,
  SearchCatalogEntries,
} from '../catalog/index.js';
import {
  GetWorkDefinition,
  ReadWorkFacts,
  TypeSystemModule,
  ValidateFieldValues,
} from '../type-system/index.js';
import { GetGameDetails } from './application/get-game-details.use-case.js';
import {
  gameSnapshotSource,
  GetWorkSnapshot,
  workSnapshotSource,
} from './application/get-work-snapshot.use-case.js';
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
import { PLATFORM_MAPPING, type PlatformMapping } from './application/ports/platform-mapping.js';
import {
  REFRESHABLE_CATALOG,
  type RefreshableCatalog,
} from './application/ports/refreshable-catalog.js';
import {
  gameRefreshSource,
  RefreshCatalogEntries,
  workRefreshSource,
} from './application/refresh-catalog-entries.use-case.js';
import {
  LOCAL_WORK_CATALOG,
  type LocalWorkCatalog,
} from './application/ports/local-work-catalog.js';
import { GetWorkDetails } from './application/get-work-details.use-case.js';
import { SearchWorks } from './application/search-works.use-case.js';
import { WorkDescriber } from './application/work-describer.js';
import {
  WORK_PROVIDER_REGISTRY,
  type WorkProviderRegistry,
} from './application/work-provider-registry.js';
import { SearchGames } from './application/search-games.use-case.js';
import { CatalogLocalGames } from './infrastructure/catalog/catalog-local-games.js';
import { TesseractTextRecognizer } from './infrastructure/ocr/tesseract-text-recognizer.js';
import {
  OpenAiCompatibleSpeechTranscriber,
  UnconfiguredSpeechTranscriber,
} from './infrastructure/speech/openai-compatible-speech-transcriber.js';
import { CatalogRefreshScheduler } from './infrastructure/jobs/catalog-refresh-scheduler.js';
import { RedisKeyValueCache } from './infrastructure/resilience/key-value-cache.js';
import { CatalogLocalWorks } from './infrastructure/catalog/catalog-local-works.js';
import { mountProvider, type MountDeps } from './infrastructure/providers/provider-descriptor.js';
import {
  createWorkProviderRegistry,
  GAME_PROVIDERS,
  GAMES_TYPE_ID,
  WORK_PROVIDERS,
} from './infrastructure/providers/providers.js';
import {
  UNCONFIGURED_PROVIDER_ID,
  UnconfiguredMetadataProvider,
} from './infrastructure/resilience/unconfigured-metadata-provider.js';
import { WorkMetadataController } from './interface/work-metadata.controller.js';
import { MetadataController } from './interface/metadata.controller.js';

const HOUR_MS = 60 * 60 * 1000;

/** Token del planificador del refresco; `null` si está desactivado o no hay proveedor. */
export const CATALOG_REFRESH_SCHEDULER = Symbol('CatalogRefreshScheduler');

/** Lo que necesita `mountProvider` para montar cualquier proveedor. */
const MOUNT_DEPS = [APP_CONFIG, PLATFORM_MAPPING, RATE_LIMITER, REDIS, CLOCK];
const mountDeps = (
  config: AppConfig,
  platforms: PlatformMapping,
  limiter: RateLimiter,
  redis: Redis,
  clock: Clock,
): MountDeps => ({ config, platforms, limiter, clock, cache: new RedisKeyValueCache(redis) });

@Module({
  imports: [CatalogModule, TypeSystemModule],
  controllers: [MetadataController, WorkMetadataController],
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
      inject: MOUNT_DEPS,
      useFactory: (...args: Parameters<typeof mountDeps>): MetadataProviderChain => {
        const deps = mountDeps(...args);
        const providers = GAME_PROVIDERS.flatMap((game) => mountProvider(game, deps) ?? []);
        return new MetadataProviderChain(
          providers.length > 0 ? providers : [new UnconfiguredMetadataProvider()],
        );
      },
    },
    {
      provide: WORK_PROVIDER_REGISTRY,
      inject: MOUNT_DEPS,
      useFactory: (...args: Parameters<typeof mountDeps>) =>
        createWorkProviderRegistry(WORK_PROVIDERS, mountDeps(...args)),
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
      provide: LOCAL_WORK_CATALOG,
      inject: [
        SearchCatalogEntries,
        FindCatalogEntryByExternalRef,
        FindCatalogEntriesByIdentifier,
        ReadWorkFacts,
      ],
      useFactory: (
        search: SearchCatalogEntries,
        find: FindCatalogEntryByExternalRef,
        findByIdentifier: FindCatalogEntriesByIdentifier,
        readFacts: ReadWorkFacts,
      ) => new CatalogLocalWorks(search, find, findByIdentifier, readFacts),
    },
    {
      provide: WorkDescriber,
      inject: [GetWorkDefinition, ReadWorkFacts],
      useFactory: (definitions: GetWorkDefinition, facts: ReadWorkFacts) =>
        new WorkDescriber(definitions, facts),
    },
    {
      provide: SearchWorks,
      inject: [WORK_PROVIDER_REGISTRY, LOCAL_WORK_CATALOG, WorkDescriber, ValidateFieldValues],
      useFactory: (
        registry: WorkProviderRegistry,
        local: LocalWorkCatalog,
        describer: WorkDescriber,
        validate: ValidateFieldValues,
      ) => new SearchWorks(registry, local, describer, validate),
    },
    {
      provide: GetWorkDetails,
      inject: [WORK_PROVIDER_REGISTRY, LOCAL_WORK_CATALOG, WorkDescriber],
      useFactory: (
        registry: WorkProviderRegistry,
        local: LocalWorkCatalog,
        describer: WorkDescriber,
      ) => new GetWorkDetails(registry, local, describer),
    },
    {
      provide: GetWorkSnapshot,
      inject: [GetGameDetails, GetWorkDetails, WORK_PROVIDER_REGISTRY, WorkDescriber],
      useFactory: (
        games: GetGameDetails,
        works: GetWorkDetails,
        registry: WorkProviderRegistry,
        describer: WorkDescriber,
      ) =>
        // Tipos de colección con alta asistida.
        new GetWorkSnapshot([
          gameSnapshotSource(GAMES_TYPE_ID, games),
          ...registry.typeIds.map((typeId) => workSnapshotSource(typeId, works, describer)),
        ]),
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
      inject: [
        REFRESHABLE_CATALOG,
        METADATA_PROVIDER_CHAIN,
        WORK_PROVIDER_REGISTRY,
        WorkDescriber,
        APP_CONFIG,
      ],
      useFactory: (
        catalog: RefreshableCatalog,
        chain: MetadataProviderChain,
        registry: WorkProviderRegistry,
        describer: WorkDescriber,
        config: AppConfig,
      ) =>
        new RefreshCatalogEntries(
          catalog,
          [
            ...chain.ids.flatMap((id) => {
              const provider = chain.provider(id);
              return provider ? [gameRefreshSource(provider)] : [];
            }),
            ...registry
              .all()
              .map(({ typeId, provider }) => workRefreshSource(typeId, provider, describer)),
          ],
          {
            maxAgeDays: config.METADATA_REFRESH_MAX_AGE_DAYS,
            batchSize: config.METADATA_REFRESH_BATCH_SIZE,
          },
        ),
    },
    {
      provide: CATALOG_REFRESH_SCHEDULER,
      inject: [APP_CONFIG, RefreshCatalogEntries, METADATA_PROVIDER_CHAIN, WORK_PROVIDER_REGISTRY],
      useFactory: (
        config: AppConfig,
        refresh: RefreshCatalogEntries,
        chain: MetadataProviderChain,
        registry: WorkProviderRegistry,
      ) =>
        config.METADATA_REFRESH_ENABLED &&
        [...chain.ids, ...registry.all().map(({ provider }) => provider.id)].some(
          (id) => id !== UNCONFIGURED_PROVIDER_ID,
        )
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
