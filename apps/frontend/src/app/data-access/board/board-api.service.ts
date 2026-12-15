import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { Ad } from '../api/generated/models/ad';
import type { AdPage } from '../api/generated/models/ad-page';
import type { CreateAdRequest } from '../api/generated/models/create-ad-request';
import { BoardService } from '../api/generated/services/board.service';

export type { Ad, AdPage, CreateAdRequest };
export type AdType = Ad['type'];
export const AD_TYPES: readonly AdType[] = ['sell', 'buy', 'swap'];
export const ADS_PAGE_SIZE = 20;
export const AD_TITLE_MAX_LENGTH = 120;
export const AD_DESCRIPTION_MAX_LENGTH = 2000;

/** Tablón de anuncios sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class BoardApi {
  private readonly board = inject(BoardService);

  ads(filter: { type?: AdType; q?: string }, cursor?: string): Observable<AdPage> {
    return this.board.listAds({
      limit: ADS_PAGE_SIZE,
      ...(filter.type ? { type: filter.type } : {}),
      ...(filter.q?.trim() ? { q: filter.q.trim() } : {}),
      ...(cursor ? { cursor } : {}),
    });
  }

  mine(cursor?: string): Observable<AdPage> {
    return this.board.listMyAds({ limit: ADS_PAGE_SIZE, ...(cursor ? { cursor } : {}) });
  }

  create(body: CreateAdRequest): Observable<Ad> {
    return this.board.createAd({ body });
  }

  close(id: string): Observable<Ad> {
    return this.board.closeAd({ id });
  }

  remove(id: string): Observable<void> {
    return this.board.deleteAd({ id });
  }
}
