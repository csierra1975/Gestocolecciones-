import type {
  Cursor,
  NewsItemRecord,
  NewsItemView,
  NewsPageResult,
  NewsRepository,
} from '../application/ports/news-repository.js';
import { NewsSource } from '../domain/news-source.js';

const iso = (date: Date) => date.toISOString();

/** Fake en memoria del puerto NewsRepository, con la misma semántica que el de PostgreSQL. */
export class InMemoryNewsRepository implements NewsRepository {
  private readonly sources = new Map<string, NewsSource>();
  private items: NewsItemRecord[] = [];

  insertSource(source: NewsSource): Promise<void> {
    if ([...this.sources.values()].some((s) => s.url === source.url)) {
      return Promise.reject(new Error(`Fuente duplicada: ${source.url}`));
    }
    this.sources.set(source.id, NewsSource.restore(source.toProps()));
    return Promise.resolve();
  }

  findSource(id: string): Promise<NewsSource | null> {
    const found = this.sources.get(id);
    return Promise.resolve(found ? NewsSource.restore(found.toProps()) : null);
  }

  findSourceByUrl(url: string): Promise<NewsSource | null> {
    const found = [...this.sources.values()].find((s) => s.url === url);
    return Promise.resolve(found ? NewsSource.restore(found.toProps()) : null);
  }

  listSources(): Promise<NewsSource[]> {
    return Promise.resolve(
      [...this.sources.values()]
        .map((s) => NewsSource.restore(s.toProps()))
        .sort(
          (a, b) =>
            a.toProps().createdAt.getTime() - b.toProps().createdAt.getTime() ||
            a.id.localeCompare(b.id),
        ),
    );
  }

  updateSource(source: NewsSource): Promise<void> {
    if (this.sources.has(source.id)) {
      this.sources.set(source.id, NewsSource.restore(source.toProps()));
    }
    return Promise.resolve();
  }

  deleteSource(id: string): Promise<boolean> {
    const existed = this.sources.delete(id);
    this.items = this.items.filter((i) => i.sourceId !== id);
    return Promise.resolve(existed);
  }

  insertItems(records: readonly NewsItemRecord[]): Promise<number> {
    let added = 0;
    for (const record of records) {
      if (!this.sources.has(record.sourceId)) continue;
      if (this.items.some((i) => i.sourceId === record.sourceId && i.guid === record.guid))
        continue;
      this.items.push({ ...record });
      added += 1;
    }
    return Promise.resolve(added);
  }

  pageItems(
    filter: { readonly sourceId?: string | undefined },
    limit: number,
    after?: Cursor,
  ): Promise<NewsPageResult> {
    const ordered = this.items
      .filter((i) => !filter.sourceId || i.sourceId === filter.sourceId)
      .sort((a, b) => b.publishedAt.getTime() - a.publishedAt.getTime() || b.id.localeCompare(a.id))
      .filter(
        (i) =>
          !after ||
          iso(i.publishedAt) < after.value ||
          (iso(i.publishedAt) === after.value && i.id < after.id),
      );
    const views: NewsItemView[] = ordered.slice(0, limit).map((i) => ({
      ...i,
      sourceName: this.sources.get(i.sourceId)?.toProps().name ?? '',
    }));
    const last = views.at(-1);
    return Promise.resolve({
      items: views,
      next: ordered.length > limit && last ? { value: iso(last.publishedAt), id: last.id } : null,
    });
  }

  pruneItems(before: Date): Promise<number> {
    const kept = this.items.filter((i) => i.publishedAt >= before);
    const removed = this.items.length - kept.length;
    this.items = kept;
    return Promise.resolve(removed);
  }
}
