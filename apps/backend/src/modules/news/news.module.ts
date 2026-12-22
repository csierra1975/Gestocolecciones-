import { Inject, Logger, Module, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/env.schema.js';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { ADMIN_AUDIT, type AdminAudit } from '../../shared-kernel/application/ports/admin-audit.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import {
  ID_GENERATOR,
  type IdGenerator,
} from '../../shared-kernel/application/ports/id-generator.js';
import { runJob } from '../../shared-kernel/infrastructure/telemetry/telemetry.js';
import {
  DeleteNewsSource,
  ListNews,
  ListNewsSources,
  RefreshAllNewsSources,
  RefreshNewsSource,
  RegisterNewsSource,
} from './application/news-use-cases.js';
import { FEED_FETCHER, type FeedFetcher } from './application/ports/feed-fetcher.js';
import { NEWS_REPOSITORY, type NewsRepository } from './application/ports/news-repository.js';
import { HttpsFeedFetcher } from './infrastructure/https-feed-fetcher.js';
import { DrizzleNewsRepository } from './infrastructure/persistence/drizzle-news-repository.js';
import { NewsController, NewsSourcesController } from './interface/news.controller.js';

const logger = new Logger('News');
const MINUTE_MS = 60_000;
const FETCH_TIMEOUT_MS = 10_000;
const FETCH_MAX_BYTES = 1_000_000;
/** La primera pasada no espera un intervalo entero, pero deja arrancar al servidor. */
const FIRST_PASS_DELAY_MS = 10_000;

/** Agregador de noticias: fuentes RSS/Atom de un administrador, descarga segura (ADR 047). */
@Module({
  controllers: [NewsController, NewsSourcesController],
  providers: [
    {
      provide: NEWS_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleNewsRepository(db),
    },
    {
      provide: FEED_FETCHER,
      useFactory: () =>
        new HttpsFeedFetcher({ timeoutMs: FETCH_TIMEOUT_MS, maxBytes: FETCH_MAX_BYTES }),
    },
    {
      provide: RegisterNewsSource,
      inject: [NEWS_REPOSITORY, ID_GENERATOR, CLOCK, ADMIN_AUDIT],
      useFactory: (news: NewsRepository, ids: IdGenerator, clock: Clock, audit: AdminAudit) =>
        new RegisterNewsSource(news, ids, clock, audit),
    },
    {
      provide: ListNewsSources,
      inject: [NEWS_REPOSITORY],
      useFactory: (news: NewsRepository) => new ListNewsSources(news),
    },
    {
      provide: DeleteNewsSource,
      inject: [NEWS_REPOSITORY, ADMIN_AUDIT],
      useFactory: (news: NewsRepository, audit: AdminAudit) => new DeleteNewsSource(news, audit),
    },
    {
      provide: RefreshNewsSource,
      inject: [NEWS_REPOSITORY, FEED_FETCHER, ID_GENERATOR, CLOCK],
      useFactory: (news: NewsRepository, fetcher: FeedFetcher, ids: IdGenerator, clock: Clock) =>
        new RefreshNewsSource(news, fetcher, ids, clock),
    },
    {
      provide: RefreshAllNewsSources,
      inject: [NEWS_REPOSITORY, RefreshNewsSource, CLOCK],
      useFactory: (news: NewsRepository, one: RefreshNewsSource, clock: Clock) =>
        new RefreshAllNewsSources(news, one, clock),
    },
    {
      provide: ListNews,
      inject: [NEWS_REPOSITORY],
      useFactory: (news: NewsRepository) => new ListNews(news),
    },
  ],
})
export class NewsModule implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private firstPass: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(RefreshAllNewsSources) private readonly refreshAll: RefreshAllNewsSources,
  ) {}

  /** Pasada al arrancar y periódica (si está activada): una a la vez, y un fallo nunca tumba el servidor. */
  onModuleInit(): void {
    if (!this.config.NEWS_REFRESH_ENABLED) return;
    this.timer = setInterval(
      () => void this.pass(),
      this.config.NEWS_REFRESH_INTERVAL_MINUTES * MINUTE_MS,
    );
    this.timer.unref();
    this.firstPass = setTimeout(() => void this.pass(), FIRST_PASS_DELAY_MS);
    this.firstPass.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    if (this.firstPass) clearTimeout(this.firstPass);
    this.firstPass = null;
  }

  private async pass(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const { refreshed, added } = await runJob('news-refresh', () => this.refreshAll.execute());
      logger.log(`Noticias: ${refreshed} fuentes revisadas, ${added} noticias nuevas`);
    } catch (error) {
      logger.error({ err: error }, 'Fallo al refrescar las noticias');
    } finally {
      this.running = false;
    }
  }
}
