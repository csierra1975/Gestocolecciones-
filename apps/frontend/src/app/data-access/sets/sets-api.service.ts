import { inject, Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';
import type { SaveSetRequest } from '../api/generated/models/save-set-request';
import type { SetDetail } from '../api/generated/models/set-detail';
import type { SetList } from '../api/generated/models/set-list';
import { SetsService } from '../api/generated/services/sets.service';

export type SetSummary = SetList['items'][number];
export type { SaveSetRequest, SetDetail };
export const SET_NAME_MAX_LENGTH = 80;
export const SET_ENTRY_TITLE_MAX_LENGTH = 120;
export const MAX_SET_ENTRIES = 1000;

/** Sets por completar sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class SetsApi {
  private readonly sets = inject(SetsService);

  list(): Observable<SetSummary[]> {
    return this.sets.listSets().pipe(map((list) => list.items));
  }

  get(id: string): Observable<SetDetail> {
    return this.sets.getSet({ id });
  }

  create(body: SaveSetRequest): Observable<SetDetail> {
    return this.sets.createSet({ body });
  }

  replace(id: string, body: SaveSetRequest): Observable<SetDetail> {
    return this.sets.replaceSet({ id, body });
  }

  remove(id: string): Observable<void> {
    return this.sets.deleteSet({ id });
  }
}
