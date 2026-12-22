import type { NewsSource } from '../../domain/news-source.js';

export interface Cursor {
  /** Fecha ISO de publicación de la última noticia de la página. */
  readonly value: string;
  readonly id: string;
}

export interface NewsItemRecord {
  readonly id: string;
  readonly sourceId: string;
  readonly guid: string;
  readonly title: string;
  readonly summary: string | null;
  readonly url: string;
  readonly author: string | null;
  readonly publishedAt: Date;
  readonly fetchedAt: Date;
}

export interface NewsItemView extends NewsItemRecord {
  readonly sourceName: string;
}

export interface NewsPageResult {
  readonly items: readonly NewsItemView[];
  readonly next: Cursor | null;
}

/** Puerto de persistencia de fuentes y noticias. */
export interface NewsRepository {
  insertSource(source: NewsSource): Promise<void>;
  findSource(id: string): Promise<NewsSource | null>;
  findSourceByUrl(url: string): Promise<NewsSource | null>;
  listSources(): Promise<NewsSource[]>;
  updateSource(source: NewsSource): Promise<void>;
  /** Borra la fuente y, en cascada, sus noticias. */
  deleteSource(id: string): Promise<boolean>;
  /** Guarda las noticias nuevas (las ya conocidas por fuente y guid se ignoran). Devuelve cuántas. */
  insertItems(items: readonly NewsItemRecord[]): Promise<number>;
  pageItems(
    filter: { readonly sourceId?: string | undefined },
    limit: number,
    after?: Cursor,
  ): Promise<NewsPageResult>;
  /** Borra las noticias publicadas antes de la fecha. */
  pruneItems(before: Date): Promise<number>;
}

export const NEWS_REPOSITORY = Symbol('NewsRepository');
