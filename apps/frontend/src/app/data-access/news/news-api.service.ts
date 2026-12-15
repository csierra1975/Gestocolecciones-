import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { NewsPage } from '../api/generated/models/news-page';
import type { NewsSource } from '../api/generated/models/news-source';
import type { NewsSourceList } from '../api/generated/models/news-source-list';
import type { RefreshNewsSourceResponse } from '../api/generated/models/refresh-news-source-response';
import { NewsService } from '../api/generated/services/news.service';

export type { NewsPage, NewsSource, NewsSourceList, RefreshNewsSourceResponse };
export type NewsEntry = NewsPage['items'][number];
export const NEWS_PAGE_SIZE = 20;

/** Noticias públicas y gestión de fuentes (administración) sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class NewsApi {
  private readonly news = inject(NewsService);

  list(cursor?: string): Observable<NewsPage> {
    return this.news.listNews({ limit: NEWS_PAGE_SIZE, ...(cursor ? { cursor } : {}) });
  }

  sources(): Observable<NewsSourceList> {
    return this.news.listNewsSources();
  }

  createSource(name: string, url: string): Observable<NewsSource> {
    return this.news.createNewsSource({ body: { name, url } });
  }

  refreshSource(id: string): Observable<RefreshNewsSourceResponse> {
    return this.news.refreshNewsSource({ id });
  }

  removeSource(id: string): Observable<void> {
    return this.news.deleteNewsSource({ id });
  }
}
