import { inject, Injectable } from '@angular/core';
import { map, type Observable } from 'rxjs';
import type { MyAchievement } from '../api/generated/models/my-achievement';
import type { PublicAchievementList } from '../api/generated/models/public-achievement-list';
import { AchievementsService } from '../api/generated/services/achievements.service';

export type { MyAchievement };
export type PublicAchievement = PublicAchievementList['items'][number];
export type AchievementCode = MyAchievement['code'];

/** Logros e insignias sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class AchievementsApi {
  private readonly achievements = inject(AchievementsService);

  mine(): Observable<MyAchievement[]> {
    return this.achievements.listMyAchievements().pipe(map((list) => list.items));
  }

  setHidden(code: AchievementCode, hidden: boolean): Observable<MyAchievement> {
    return this.achievements.setAchievementVisibility({ code, body: { hidden } });
  }

  ofProfile(handle: string): Observable<PublicAchievement[]> {
    return this.achievements.listPublicAchievements({ handle }).pipe(map((list) => list.items));
  }
}
