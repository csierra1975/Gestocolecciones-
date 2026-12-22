import type { AdminAudit } from '../../../shared-kernel/application/ports/admin-audit.js';
import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { FeedError } from '../domain/feed-errors.js';
import { parseFeed } from '../domain/feed-parser.js';
import { NewsSource } from '../domain/news-source.js';
import type { FeedFetcher } from './ports/feed-fetcher.js';
import type {
  Cursor,
  NewsItemRecord,
  NewsPageResult,
  NewsRepository,
} from './ports/news-repository.js';

export const MAX_NEWS_SOURCES = 30;
/** Las noticias más antiguas que esto se borran tras cada pasada. */
export const NEWS_RETENTION_DAYS = 90;
const DAY_MS = 24 * 60 * 60 * 1000;

const sourceNotFound = () => new NotFoundError('news_source_not_found');

export class RegisterNewsSource {
  constructor(
    private readonly news: NewsRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly audit: AdminAudit,
  ) {}

  async execute(command: {
    actorId: string;
    name: string;
    url: string;
  }): Promise<Result<NewsSource, ValidationError | ConflictError>> {
    const created = NewsSource.register({
      id: this.ids.next(),
      name: command.name,
      url: command.url,
      now: this.clock.now(),
    });
    if (!created.ok) return created;
    if ((await this.news.listSources()).length >= MAX_NEWS_SOURCES) {
      return err(new ConflictError('news_source_limit_reached'));
    }
    if (await this.news.findSourceByUrl(created.value.url)) {
      return err(new ConflictError('news_source_already_exists'));
    }
    await this.news.insertSource(created.value);
    await this.audit.record({
      actorId: command.actorId,
      action: 'news_source_added',
      detail: created.value.url,
    });
    return ok(created.value);
  }
}

export class ListNewsSources {
  constructor(private readonly news: NewsRepository) {}

  execute(): Promise<NewsSource[]> {
    return this.news.listSources();
  }
}

export class DeleteNewsSource {
  constructor(
    private readonly news: NewsRepository,
    private readonly audit: AdminAudit,
  ) {}

  async execute(command: {
    actorId: string;
    sourceId: string;
  }): Promise<Result<void, NotFoundError>> {
    const source = await this.news.findSource(command.sourceId);
    if (!source || !(await this.news.deleteSource(source.id))) {
      return err(sourceNotFound());
    }
    await this.audit.record({
      actorId: command.actorId,
      action: 'news_source_removed',
      detail: source.url,
    });
    return ok(undefined);
  }
}

export interface RefreshOutcome {
  readonly source: NewsSource;
  readonly added: number;
}

/** Descarga una fuente, guarda lo nuevo y anota el resultado (también los fallos). */
export class RefreshNewsSource {
  constructor(
    private readonly news: NewsRepository,
    private readonly fetcher: FeedFetcher,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(command: { sourceId: string }): Promise<Result<RefreshOutcome, NotFoundError>> {
    const source = await this.news.findSource(command.sourceId);
    return source ? ok(await this.refresh(source)) : err(sourceNotFound());
  }

  async refresh(source: NewsSource): Promise<RefreshOutcome> {
    const now = this.clock.now();
    try {
      const entries = parseFeed(await this.fetcher.fetch(source.url), now);
      const records: NewsItemRecord[] = entries.map((entry) => ({
        id: this.ids.next(),
        sourceId: source.id,
        guid: entry.guid,
        title: entry.title,
        summary: entry.summary,
        url: entry.url,
        author: entry.author,
        publishedAt: entry.publishedAt ?? now,
        fetchedAt: now,
      }));
      const added = await this.news.insertItems(records);
      const updated = source.succeeded(now);
      await this.news.updateSource(updated);
      return { source: updated, added };
    } catch (error) {
      const updated = source.failed(error instanceof FeedError ? error.code : 'feed_unexpected');
      await this.news.updateSource(updated);
      return { source: updated, added: 0 };
    }
  }
}

/** Pasada automática: refresca todas las fuentes (una a una) y poda lo antiguo. */
export class RefreshAllNewsSources {
  constructor(
    private readonly news: NewsRepository,
    private readonly refreshOne: RefreshNewsSource,
    private readonly clock: Clock,
  ) {}

  async execute(): Promise<{ refreshed: number; added: number }> {
    let refreshed = 0;
    let added = 0;
    for (const source of await this.news.listSources()) {
      if (!source.shouldAutoRefresh) continue;
      const outcome = await this.refreshOne.refresh(source);
      refreshed += 1;
      added += outcome.added;
    }
    await this.news.pruneItems(new Date(this.clock.now().getTime() - NEWS_RETENTION_DAYS * DAY_MS));
    return { refreshed, added };
  }
}

export class ListNews {
  constructor(private readonly news: NewsRepository) {}

  execute(query: {
    sourceId?: string | undefined;
    limit: number;
    after?: Cursor | undefined;
  }): Promise<NewsPageResult> {
    return this.news.pageItems({ sourceId: query.sourceId }, query.limit, query.after);
  }
}
