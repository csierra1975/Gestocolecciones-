import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { ActivityPage } from '../api/generated/models/activity-page';
import { ActivityService } from '../api/generated/services/activity.service';

export type { ActivityPage };
export type ActivityEntry = ActivityPage['items'][number];

/** `portal`: novedades públicas de todos; `feed`: las de quien sigues. */
export type ActivitySource = 'portal' | 'feed';
export const ACTIVITY_PAGE_SIZE = 20;

/** Portal de novedades y feed sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class ActivityApi {
  private readonly activity = inject(ActivityService);

  page(source: ActivitySource, cursor?: string): Observable<ActivityPage> {
    const params = { limit: ACTIVITY_PAGE_SIZE, ...(cursor ? { cursor } : {}) };
    return source === 'portal' ? this.activity.getPortal(params) : this.activity.getMyFeed(params);
  }
}
