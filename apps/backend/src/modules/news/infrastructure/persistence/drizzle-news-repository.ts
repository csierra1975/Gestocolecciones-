import { and, desc, eq, lt, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type {
  Cursor,
  NewsItemRecord,
  NewsItemView,
  NewsPageResult,
  NewsRepository,
} from '../../application/ports/news-repository.js';
import { NewsSource } from '../../domain/news-source.js';
import { newsItems, newsSources, type NewsSourceRow } from './news.schema.js';

export class DrizzleNewsRepository implements NewsRepository {
  constructor(private readonly db: Database) {}

  async insertSource(source: NewsSource): Promise<void> {
    await this.db.insert(newsSources).values(toRow(source));
  }

  async findSource(id: string): Promise<NewsSource | null> {
    const [row] = await this.db.select().from(newsSources).where(eq(newsSources.id, id)).limit(1);
    return row ? toSource(row) : null;
  }

  async findSourceByUrl(url: string): Promise<NewsSource | null> {
    const [row] = await this.db.select().from(newsSources).where(eq(newsSources.url, url)).limit(1);
    return row ? toSource(row) : null;
  }

  async listSources(): Promise<NewsSource[]> {
    const rows = await this.db
      .select()
      .from(newsSources)
      .orderBy(newsSources.createdAt, newsSources.id);
    return rows.map(toSource);
  }

  async updateSource(source: NewsSource): Promise<void> {
    const row = toRow(source);
    await this.db
      .update(newsSources)
      .set({
        lastFetchedAt: row.lastFetchedAt,
        lastError: row.lastError,
        consecutiveFailures: row.consecutiveFailures,
      })
      .where(eq(newsSources.id, row.id));
  }

  async deleteSource(id: string): Promise<boolean> {
    const deleted = await this.db
      .delete(newsSources)
      .where(eq(newsSources.id, id))
      .returning({ id: newsSources.id });
    return deleted.length === 1;
  }

  async insertItems(records: readonly NewsItemRecord[]): Promise<number> {
    if (records.length === 0) return 0;
    const inserted = await this.db
      .insert(newsItems)
      .values(records.map((r) => ({ ...r })))
      .onConflictDoNothing({ target: [newsItems.sourceId, newsItems.guid] })
      .returning({ id: newsItems.id });
    return inserted.length;
  }

  async pageItems(
    filter: { readonly sourceId?: string | undefined },
    limit: number,
    after?: Cursor,
  ): Promise<NewsPageResult> {
    const conditions: SQL[] = [];
    if (filter.sourceId) conditions.push(eq(newsItems.sourceId, filter.sourceId));
    if (after) {
      conditions.push(
        sql`(${newsItems.publishedAt}, ${newsItems.id}) < (${new Date(after.value)}, ${after.id})`,
      );
    }
    const rows = await this.db
      .select({ item: newsItems, sourceName: newsSources.name })
      .from(newsItems)
      .innerJoin(newsSources, eq(newsSources.id, newsItems.sourceId))
      .where(conditions.length > 0 ? and(...conditions) : undefined)
      .orderBy(desc(newsItems.publishedAt), desc(newsItems.id))
      .limit(limit + 1);
    const last = rows.length > limit ? rows[limit - 1] : undefined;
    const items: NewsItemView[] = rows
      .slice(0, limit)
      .map(({ item, sourceName }) => ({ ...item, sourceName }));
    return {
      items,
      next: last ? { value: last.item.publishedAt.toISOString(), id: last.item.id } : null,
    };
  }

  async pruneItems(before: Date): Promise<number> {
    const deleted = await this.db
      .delete(newsItems)
      .where(lt(newsItems.publishedAt, before))
      .returning({ id: newsItems.id });
    return deleted.length;
  }
}

function toRow(source: NewsSource): NewsSourceRow {
  return { ...source.toProps() };
}

function toSource(row: NewsSourceRow): NewsSource {
  return NewsSource.restore({ ...row });
}
