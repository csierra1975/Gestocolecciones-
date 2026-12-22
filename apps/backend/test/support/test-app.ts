import 'reflect-metadata';
import { Test } from '@nestjs/testing';
import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import { AppModule } from '../../src/app.module.js';
import { configureApp, createFastifyAdapter } from '../../src/bootstrap/create-app.js';
import { loadConfig } from '../../src/config/env.schema.js';
import { PG_POOL } from '../../src/infrastructure/database/database.module.js';
import { REDIS } from '../../src/infrastructure/redis/redis.module.js';
import { RATE_LIMITER } from '../../src/shared-kernel/application/ports/rate-limiter.js';
import { FixedClock } from '../../src/shared-kernel/testing/fixed-clock.js';
import { InMemoryAdminActionRepository } from '../../src/modules/identity/testing/in-memory-admin-action-repository.js';
import { FakeOAuthProvider } from '../../src/modules/identity/testing/fake-oauth-provider.js';
import { InMemoryOAuthIdentityRepository } from '../../src/modules/identity/testing/in-memory-oauth-identity-repository.js';
import { InMemoryOAuthStateStore } from '../../src/modules/identity/testing/in-memory-oauth-state-store.js';
import { InMemoryRateLimiter } from '../../src/shared-kernel/testing/in-memory-rate-limiter.js';
import { HEALTH_INDICATORS, type HealthIndicator } from '../../src/modules/health/index.js';
import {
  ACCOUNT_MAILER,
  ACCOUNT_TOKEN_REPOSITORY,
  ADMIN_ACTION_REPOSITORY,
  BREACHED_PASSWORD_CHECKER,
  LOGIN_ATTEMPT_STORE,
  OAUTH_IDENTITY_REPOSITORY,
  OAUTH_PROVIDERS,
  OAUTH_STATE_STORE,
  PASSKEY_CHALLENGE_STORE,
  PASSKEY_REPOSITORY,
  PASSWORD_HASHER,
  RECOVERY_CODE_REPOSITORY,
  REFRESH_SESSION_REPOSITORY,
  TOTP,
  TOTP_FACTOR_REPOSITORY,
  USER_REPOSITORY,
} from '../../src/modules/identity/index.js';
import {
  COLLECTION_REPOSITORY,
  COLLECTION_STATS_READER,
  ITEM_REPOSITORY,
} from '../../src/modules/collections/index.js';
import { InMemoryCollectionStatsReader } from '../../src/modules/collections/testing/in-memory-collection-stats-reader.js';
import { InMemoryCollectionRepository } from '../../src/modules/collections/testing/in-memory-collection-repository.js';
import { InMemoryItemRepository } from '../../src/modules/collections/testing/in-memory-item-repository.js';
import { CATALOG_ENTRY_REPOSITORY, PLATFORM_CATALOG } from '../../src/modules/catalog/index.js';
import { InMemoryCatalogEntryRepository } from '../../src/modules/catalog/testing/in-memory-catalog-entry-repository.js';
import { InMemoryPlatformCatalog } from '../../src/modules/catalog/testing/in-memory-platform-catalog.js';
import { GAME_BOY, PS2, SWITCH } from '../../src/modules/catalog/testing/platform.fixtures.js';
import {
  METADATA_PROVIDER_CHAIN,
  MetadataProviderChain,
  WORK_PROVIDER_REGISTRY,
  WorkProviderRegistry,
  SPEECH_TRANSCRIBER,
  TEXT_RECOGNIZER,
} from '../../src/modules/metadata/index.js';
import { PHOTO_REPOSITORY, PHOTO_STORAGE } from '../../src/modules/media/index.js';
import {
  BARCODE_INDEX,
  EXPORT_JOB_REPOSITORY,
  IMPORT_JOB_REPOSITORY,
  IMPORT_QUEUE,
  IdentifyImport,
  RunExport,
  RunImport,
} from '../../src/modules/import-export/index.js';
import { ACTIVITY_REPOSITORY } from '../../src/modules/activity/index.js';
import {
  DispatchOutbox,
  NOTIFICATION_REPOSITORY,
  OUTBOX_REPOSITORY,
  OUTBOX_SCHEDULER,
  PREFERENCES_REPOSITORY,
  NOTIFICATION_MAILER,
} from '../../src/modules/notifications/index.js';
import { InMemoryPreferencesRepository } from '../../src/modules/notifications/testing/in-memory-preferences-repository.js';
import { FakeNotificationMailer } from '../../src/modules/notifications/testing/fake-notification-mailer.js';
import { InMemoryNotificationStore } from '../../src/modules/notifications/testing/in-memory-notification-store.js';
import {
  COMMENT_REPOSITORY,
  LIKE_REPOSITORY,
  RATING_REPOSITORY,
} from '../../src/modules/social/index.js';
import {
  AUDIT_LOG,
  BLOCK_REPOSITORY,
  REPORT_REPOSITORY,
} from '../../src/modules/moderation/index.js';
import {
  InMemoryAuditLog,
  InMemoryBlockRepository,
  InMemoryReportRepository,
} from '../../src/modules/moderation/testing/in-memory-moderation.js';
import { MESSAGING_REPOSITORY } from '../../src/modules/messaging/index.js';
import { AD_REPOSITORY } from '../../src/modules/board/index.js';
import { SET_REPOSITORY } from '../../src/modules/sets/index.js';
import { InMemorySetRepository } from '../../src/modules/sets/testing/in-memory-set-repository.js';
import { LOAN_REPOSITORY, RemindOverdueLoans } from '../../src/modules/loans/index.js';
import { ACHIEVEMENT_REPOSITORY } from '../../src/modules/achievements/index.js';
import {
  CHALLENGE_REPOSITORY,
  PublishChallengeResults,
} from '../../src/modules/challenges/index.js';
import {
  MARKET_SNAPSHOT_REPOSITORY,
  TakeMarketSnapshots,
} from '../../src/modules/valuation/index.js';
import { InMemoryMarketSnapshotRepository } from '../../src/modules/valuation/testing/in-memory-market-snapshot-repository.js';
import {
  EXCHANGE_RATE_REPOSITORY,
  EXCHANGE_RATE_SOURCE,
  RefreshExchangeRates,
} from '../../src/modules/exchange-rates/index.js';
import { FakeExchangeRateSource } from '../../src/modules/exchange-rates/testing/fake-exchange-rate-source.js';
import { InMemoryExchangeRateRepository } from '../../src/modules/exchange-rates/testing/in-memory-exchange-rate-repository.js';
import { SHARE_CARD_RENDERER } from '../../src/modules/showcase/index.js';
import { FakeShareCardRenderer } from '../../src/modules/showcase/testing/fake-share-card-renderer.js';
import { InMemoryChallengeRepository } from '../../src/modules/challenges/testing/in-memory-challenge-repository.js';
import { InMemoryAchievementRepository } from '../../src/modules/achievements/testing/in-memory-achievement-repository.js';
import { InMemoryLoanRepository } from '../../src/modules/loans/testing/in-memory-loan-repository.js';
import { WISH_REPOSITORY } from '../../src/modules/wishlist/index.js';
import { InMemoryWishRepository } from '../../src/modules/wishlist/testing/in-memory-wish-repository.js';
import { FEED_FETCHER, NEWS_REPOSITORY } from '../../src/modules/news/index.js';
import { FakeFeedFetcher } from '../../src/modules/news/testing/fake-feed-fetcher.js';
import { InMemoryNewsRepository } from '../../src/modules/news/testing/in-memory-news-repository.js';
import { InMemoryAdRepository } from '../../src/modules/board/testing/in-memory-ad-repository.js';
import { TRADE_REPOSITORY } from '../../src/modules/trading/index.js';
import { AGREEMENT_REPOSITORY } from '../../src/modules/agreements/index.js';
import { InMemoryAgreementRepository } from '../../src/modules/agreements/testing/in-memory-agreement-repository.js';
import { InMemoryTradeRepository } from '../../src/modules/trading/testing/in-memory-trade-repository.js';
import { InMemoryMessagingRepository } from '../../src/modules/messaging/testing/in-memory-messaging-repository.js';
import { InMemoryCommentRepository } from '../../src/modules/social/testing/in-memory-comment-repository.js';
import { InMemoryRatingRepository } from '../../src/modules/social/testing/in-memory-rating-repository.js';
import { InMemoryLikeRepository } from '../../src/modules/social/testing/in-memory-like-repository.js';
import { InMemoryActivityRepository } from '../../src/modules/activity/testing/in-memory-activity-repository.js';
import { FOLLOW_REPOSITORY, PROFILE_REPOSITORY } from '../../src/modules/profiles/index.js';
import { InMemoryFollowRepository } from '../../src/modules/profiles/testing/in-memory-follow-repository.js';
import { InMemoryProfileRepository } from '../../src/modules/profiles/testing/in-memory-profile-repository.js';
import { InMemoryExportJobRepository } from '../../src/modules/import-export/testing/in-memory-export-job-repository.js';
import { InMemoryBarcodeIndex } from '../../src/modules/import-export/testing/in-memory-barcode-index.js';
import { InMemoryImportJobRepository } from '../../src/modules/import-export/testing/in-memory-import-job-repository.js';
import { InlineImportQueue } from '../../src/modules/import-export/testing/inline-import-queue.js';
import type { PhotoStorage } from '../../src/modules/media/application/ports/photo-storage.js';
import { InMemoryPhotoRepository } from '../../src/modules/media/testing/in-memory-photo-repository.js';
import { InMemoryPhotoStorage } from '../../src/modules/media/testing/in-memory-photo-storage.js';
import { FakeMetadataProvider } from '../../src/modules/metadata/testing/fake-metadata-provider.js';
import { BOOK_FIXTURES } from '../../src/modules/metadata/testing/book.fixtures.js';
import { CARD_FIXTURES } from '../../src/modules/metadata/testing/card.fixtures.js';
import { FakeWorkProvider } from '../../src/modules/metadata/testing/fake-work-provider.js';
import { FakeSpeechTranscriber } from '../../src/modules/metadata/testing/fake-speech-transcriber.js';
import { FakeTextRecognizer } from '../../src/modules/metadata/testing/fake-text-recognizer.js';
import { FakeHealthIndicator } from '../../src/modules/health/testing/fake-health-indicator.js';
import { FakeAccountMailer } from '../../src/modules/identity/testing/fake-account-mailer.js';
import { FakeTotp } from '../../src/modules/identity/testing/fake-totp.js';
import { InMemoryPasskeyChallengeStore } from '../../src/modules/identity/testing/in-memory-passkey-challenge-store.js';
import { InMemoryPasskeyRepository } from '../../src/modules/identity/testing/in-memory-passkey-repository.js';
import { InMemoryRecoveryCodeRepository } from '../../src/modules/identity/testing/in-memory-recovery-code-repository.js';
import { InMemoryTotpFactorRepository } from '../../src/modules/identity/testing/in-memory-totp-factor-repository.js';

import { FakeBreachedPasswordChecker } from '../../src/modules/identity/testing/fake-breached-password-checker.js';
import { InMemoryLoginAttemptStore } from '../../src/modules/identity/testing/in-memory-login-attempt-store.js';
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
  METADATA_REFRESH_ENABLED: 'false',
  EXCHANGE_RATES_ENABLED: 'false',
  NEWS_REFRESH_ENABLED: 'false',
  LOANS_REMINDER_ENABLED: 'false',
  CHALLENGES_RESULTS_ENABLED: 'false',
  MARKET_SNAPSHOTS_ENABLED: 'false',
  MEDIA_PURGE_ENABLED: 'false',
});

export interface TestAppOptions {
  readonly indicators?: HealthIndicator[];
  /** Almacenamiento de fotos real (p. ej. en disco); por defecto, uno en memoria. */
  readonly photoStorage?: PhotoStorage;
}

/** Reloj de los fakes de rate limit y bloqueo: los tests lo avanzan para que caduquen. */
export type TestClock = FixedClock;

/** Aplicación de test y los fakes que sustituyen a sus dependencias externas. */
export interface TestApp {
  readonly app: NestFastifyApplication;
  readonly users: InMemoryUserRepository;
  readonly accountTokens: InMemoryAccountTokenRepository;
  readonly mailer: FakeAccountMailer;
  /** Proveedor de login social: cada código se aprueba con `google.approve(state, perfil)`. */
  readonly google: FakeOAuthProvider;
  readonly oauthIdentities: InMemoryOAuthIdentityRepository;
  readonly sessions: InMemoryRefreshSessionRepository;
  readonly rateLimiter: InMemoryRateLimiter;
  readonly collections: InMemoryCollectionRepository;
  readonly items: InMemoryItemRepository;
  readonly platforms: InMemoryPlatformCatalog;
  /** Proveedor principal (IGDB) y respaldo (RAWG) de la cadena de metadatos. */
  readonly metadata: FakeMetadataProvider;
  readonly rawg: FakeMetadataProvider;
  /** Proveedor de películas (TMDB). */
  readonly movies: FakeWorkProvider;
  /** Proveedor de cartas Magic (Scryfall). */
  readonly cards: FakeWorkProvider;
  /** Proveedor de libros simulado. */
  readonly books: FakeWorkProvider;
  /** OCR de la identificación por portada: «lee» las líneas que se le configuren. */
  readonly ocr: FakeTextRecognizer;
  readonly speech: FakeSpeechTranscriber;
  readonly catalogEntries: InMemoryCatalogEntryRepository;
  readonly photos: InMemoryPhotoRepository;
  readonly photoStorage: InMemoryPhotoStorage;
  readonly importJobs: InMemoryImportJobRepository;
  /** Cola de importaciones sin Redis: ejecuta cada paso al momento (o en pausa, con drain). */
  readonly importQueue: InlineImportQueue;
  readonly exportJobs: InMemoryExportJobRepository;
  readonly profiles: InMemoryProfileRepository;
  /** Descargas de feeds programables (el agregador de noticias nunca sale a la red). */
  readonly feeds: FakeFeedFetcher;
  /** Correos de avisos «enviados» (en memoria). */
  readonly notificationMails: FakeNotificationMailer;
  readonly follows: InMemoryFollowRepository;
  readonly activity: InMemoryActivityRepository;
  readonly comments: InMemoryCommentRepository;
  readonly likes: InMemoryLikeRepository;
  readonly ratings: InMemoryRatingRepository;
  /** Outbox y avisos en memoria; el procesador no corre solo: `drainOutbox()` lo ejecuta. */
  readonly notifications: InMemoryNotificationStore;
  drainOutbox(): Promise<{ delivered: number; failed: number }>;
  /** Entrega lo pendiente y olvida los avisos: para empezar un test sin los de la preparación. */
  settleNotifications(): Promise<void>;
  /** Préstamos en memoria, para envejecerlos sin esperar días. */
  readonly loans: InMemoryLoanRepository;
  /** Lanza a mano la pasada de avisos de préstamos vencidos; devuelve cuántos avisó. */
  remindLoans(): Promise<number>;
  /** Toma a mano la instantánea semanal del valor de mercado; devuelve cuántas estimaciones. */
  takeMarketSnapshots(): Promise<number>;
  /** Fuente de tipos de cambio programable (ninguna llamada al BCE). */
  readonly exchangeRateSource: FakeExchangeRateSource;
  /** Descarga a mano los tipos de cambio de `exchangeRateSource`. */
  refreshExchangeRates(): Promise<void>;
  /** Tarjetas para redes que se han dibujado, sin dibujarlas de verdad. */
  readonly shareCards: FakeShareCardRenderer;
  /** Retos en memoria, para mover sus fechas sin esperar. */
  readonly challenges: InMemoryChallengeRepository;
  /** Lanza a mano la pasada de resultados de los retos; devuelve cuántos ha cerrado. */
  publishChallengeResults(): Promise<number>;
  readonly clock: TestClock;
  /** Rutas registradas en Fastify (método y URL), para comprobar el contrato OpenAPI. */
  readonly routes: readonly { method: string; url: string }[];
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
  const clock = new FixedClock();
  const google = new FakeOAuthProvider();
  const oauthIdentities = new InMemoryOAuthIdentityRepository();
  const challenges = new InMemoryChallengeRepository();
  const shareCards = new FakeShareCardRenderer();
  const rateLimiter = new InMemoryRateLimiter(clock);
  const collections = new InMemoryCollectionRepository();
  const items = new InMemoryItemRepository();
  const platforms = new InMemoryPlatformCatalog([PS2, SWITCH, GAME_BOY]);
  // Se presenta como IGDB para que el alta asistida guarde un origen válido.
  const metadata = new FakeMetadataProvider(undefined, 'igdb');
  const rawg = new FakeMetadataProvider(undefined, 'rawg');
  const movies = new FakeWorkProvider(undefined, 'tmdb');
  const cards = new FakeWorkProvider(CARD_FIXTURES, 'scryfall');
  const books = new FakeWorkProvider(BOOK_FIXTURES, 'openlibrary');
  const ocr = new FakeTextRecognizer();
  const speech = new FakeSpeechTranscriber();
  const catalogEntries = new InMemoryCatalogEntryRepository();
  const photos = new InMemoryPhotoRepository();
  const photoStorage = new InMemoryPhotoStorage();
  const importJobs = new InMemoryImportJobRepository();
  const importQueue = new InlineImportQueue();
  const exportJobs = new InMemoryExportJobRepository();
  const profiles = new InMemoryProfileRepository();
  const feeds = new FakeFeedFetcher();
  const loans = new InMemoryLoanRepository();
  const exchangeRateSource = new FakeExchangeRateSource();
  const notificationMails = new FakeNotificationMailer();
  const follows = new InMemoryFollowRepository(profiles);
  const activity = new InMemoryActivityRepository();
  const comments = new InMemoryCommentRepository();
  const likes = new InMemoryLikeRepository();
  const ratings = new InMemoryRatingRepository();
  const notifications = new InMemoryNotificationStore();

  const moduleRef = await Test.createTestingModule({
    imports: [AppModule.forRoot(testConfig)],
  })
    .overrideProvider(PG_POOL)
    .useValue({ end: () => Promise.resolve() })
    .overrideProvider(REDIS)
    .useValue({ disconnect: () => undefined })
    .overrideProvider(HEALTH_INDICATORS)
    .useValue(options.indicators ?? [new FakeHealthIndicator('database')])
    .overrideProvider(ADMIN_ACTION_REPOSITORY)
    .useValue(new InMemoryAdminActionRepository())
    .overrideProvider(USER_REPOSITORY)
    .useValue(users)
    .overrideProvider(ACCOUNT_TOKEN_REPOSITORY)
    .useValue(accountTokens)
    .overrideProvider(RATE_LIMITER)
    .useValue(rateLimiter)
    .overrideProvider(LOGIN_ATTEMPT_STORE)
    .useValue(new InMemoryLoginAttemptStore(clock))
    .overrideProvider(REFRESH_SESSION_REPOSITORY)
    .useValue(sessions)
    .overrideProvider(ACCOUNT_MAILER)
    .useValue(mailer)
    .overrideProvider(PASSWORD_HASHER)
    .useValue(new FakePasswordHasher())
    .overrideProvider(OAUTH_PROVIDERS)
    .useValue([google])
    .overrideProvider(OAUTH_STATE_STORE)
    .useValue(new InMemoryOAuthStateStore(clock))
    .overrideProvider(OAUTH_IDENTITY_REPOSITORY)
    .useValue(oauthIdentities)
    .overrideProvider(PASSKEY_REPOSITORY)
    .useValue(new InMemoryPasskeyRepository())
    .overrideProvider(PASSKEY_CHALLENGE_STORE)
    .useValue(new InMemoryPasskeyChallengeStore(clock))
    .overrideProvider(TOTP)
    .useValue(new FakeTotp(clock))
    .overrideProvider(TOTP_FACTOR_REPOSITORY)
    .useValue(new InMemoryTotpFactorRepository())
    .overrideProvider(RECOVERY_CODE_REPOSITORY)
    .useValue(new InMemoryRecoveryCodeRepository())
    .overrideProvider(COLLECTION_REPOSITORY)
    .useValue(collections)
    .overrideProvider(ITEM_REPOSITORY)
    .useValue(items)
    .overrideProvider(COLLECTION_STATS_READER)
    .useValue(new InMemoryCollectionStatsReader(() => items.allProps()))
    .overrideProvider(PLATFORM_CATALOG)
    .useValue(platforms)
    .overrideProvider(CATALOG_ENTRY_REPOSITORY)
    .useValue(catalogEntries)
    .overrideProvider(METADATA_PROVIDER_CHAIN)
    .useValue(new MetadataProviderChain([metadata, rawg]))
    .overrideProvider(WORK_PROVIDER_REGISTRY)
    .useValue(
      new WorkProviderRegistry([
        { typeId: 'movies', providers: [movies] },
        { typeId: 'magic_cards', providers: [cards] },
        { typeId: 'books', providers: [books] },
      ]),
    )
    .overrideProvider(TEXT_RECOGNIZER)
    .useValue(ocr)
    .overrideProvider(SPEECH_TRANSCRIBER)
    .useValue(speech)
    .overrideProvider(PHOTO_REPOSITORY)
    .useValue(photos)
    .overrideProvider(PHOTO_STORAGE)
    .useValue(options.photoStorage ?? photoStorage)
    .overrideProvider(IMPORT_JOB_REPOSITORY)
    .useValue(importJobs)
    .overrideProvider(BARCODE_INDEX)
    .useValue(new InMemoryBarcodeIndex())
    .overrideProvider(IMPORT_QUEUE)
    .useValue(importQueue)
    .overrideProvider(EXPORT_JOB_REPOSITORY)
    .useValue(exportJobs)
    .overrideProvider(PROFILE_REPOSITORY)
    .useValue(profiles)
    .overrideProvider(FOLLOW_REPOSITORY)
    .useValue(follows)
    .overrideProvider(ACTIVITY_REPOSITORY)
    .useValue(activity)
    .overrideProvider(COMMENT_REPOSITORY)
    .useValue(comments)
    .overrideProvider(LIKE_REPOSITORY)
    .useValue(likes)
    .overrideProvider(RATING_REPOSITORY)
    .useValue(ratings)
    .overrideProvider(REPORT_REPOSITORY)
    .useValue(new InMemoryReportRepository())
    .overrideProvider(BLOCK_REPOSITORY)
    .useValue(new InMemoryBlockRepository())
    .overrideProvider(AUDIT_LOG)
    .useValue(new InMemoryAuditLog())
    .overrideProvider(MESSAGING_REPOSITORY)
    .useValue(new InMemoryMessagingRepository())
    .overrideProvider(PREFERENCES_REPOSITORY)
    .useValue(new InMemoryPreferencesRepository())
    .overrideProvider(NOTIFICATION_MAILER)
    .useValue(notificationMails)
    .overrideProvider(SET_REPOSITORY)
    .useValue(new InMemorySetRepository())
    .overrideProvider(LOAN_REPOSITORY)
    .useValue(loans)
    .overrideProvider(MARKET_SNAPSHOT_REPOSITORY)
    .useValue(new InMemoryMarketSnapshotRepository())
    .overrideProvider(EXCHANGE_RATE_REPOSITORY)
    .useValue(new InMemoryExchangeRateRepository())
    .overrideProvider(EXCHANGE_RATE_SOURCE)
    .useValue(exchangeRateSource)
    .overrideProvider(SHARE_CARD_RENDERER)
    .useValue(shareCards)
    .overrideProvider(CHALLENGE_REPOSITORY)
    .useValue(challenges)
    .overrideProvider(ACHIEVEMENT_REPOSITORY)
    .useValue(new InMemoryAchievementRepository())
    .overrideProvider(WISH_REPOSITORY)
    .useValue(new InMemoryWishRepository())
    .overrideProvider(NEWS_REPOSITORY)
    .useValue(new InMemoryNewsRepository())
    .overrideProvider(FEED_FETCHER)
    .useValue(feeds)
    .overrideProvider(AD_REPOSITORY)
    .useValue(new InMemoryAdRepository())
    .overrideProvider(TRADE_REPOSITORY)
    .useValue(new InMemoryTradeRepository())
    .overrideProvider(AGREEMENT_REPOSITORY)
    .useValue(new InMemoryAgreementRepository())
    .overrideProvider(OUTBOX_REPOSITORY)
    .useValue(notifications)
    .overrideProvider(NOTIFICATION_REPOSITORY)
    .useValue(notifications)
    .overrideProvider(OUTBOX_SCHEDULER)
    .useValue({ kick: () => undefined })
    .overrideProvider(BREACHED_PASSWORD_CHECKER)
    .useValue(new FakeBreachedPasswordChecker())
    .compile();

  const identifyImport = moduleRef.get(IdentifyImport);
  const runImport = moduleRef.get(RunImport);
  const runExport = moduleRef.get(RunExport);
  importQueue.bind({
    identify: (id) => identifyImport.execute(id),
    run: (id) => runImport.execute(id),
    export: (id) => runExport.execute(id),
  });

  const app = moduleRef.createNestApplication<NestFastifyApplication>(
    createFastifyAdapter(testConfig),
    { bufferLogs: true },
  );
  const routes: { method: string; url: string }[] = [];
  app
    .getHttpAdapter()
    .getInstance()
    .addHook('onRoute', (route) => {
      for (const method of [route.method].flat()) {
        routes.push({ method, url: route.url });
      }
    });
  await configureApp(app, testConfig);
  await app.init();
  await app.getHttpAdapter().getInstance().ready();
  return {
    app,
    users,
    accountTokens,
    mailer,
    google,
    oauthIdentities,
    sessions,
    rateLimiter,
    collections,
    items,
    platforms,
    metadata,
    rawg,
    movies,
    cards,
    books,
    ocr,
    speech,
    catalogEntries,
    photos,
    photoStorage,
    importJobs,
    importQueue,
    exportJobs,
    profiles,
    feeds,
    loans,
    notificationMails,
    follows,
    activity,
    comments,
    likes,
    ratings,
    notifications,
    drainOutbox: () => moduleRef.get(DispatchOutbox).drain(),
    settleNotifications: async () => {
      await moduleRef.get(DispatchOutbox).drain();
      notifications.forgetNotifications();
    },
    remindLoans: () => moduleRef.get(RemindOverdueLoans).execute(),
    shareCards,
    takeMarketSnapshots: () => moduleRef.get(TakeMarketSnapshots).execute(),
    exchangeRateSource,
    refreshExchangeRates: async () => {
      const result = await moduleRef.get(RefreshExchangeRates).execute();
      if (!result.ok)
        throw new Error(`Tipos de cambio inválidos: ${JSON.stringify(result.error.issues)}`);
    },
    challenges,
    publishChallengeResults: () => moduleRef.get(PublishChallengeResults).execute(),
    clock,
    routes,
    close: () => app.close(),
  };
}
