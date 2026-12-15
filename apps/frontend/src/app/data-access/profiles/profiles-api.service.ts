import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { FollowStatus } from '../api/generated/models/follow-status';
import type { Profile } from '../api/generated/models/profile';
import type { ProfileSummaryPage } from '../api/generated/models/profile-summary-page';
import type { PublicProfile } from '../api/generated/models/public-profile';
import type { UpdateProfileRequest } from '../api/generated/models/update-profile-request';
import { ProfilesService } from '../api/generated/services/profiles.service';

export type { FollowStatus, Profile, ProfileSummaryPage, PublicProfile, UpdateProfileRequest };

export type FollowDirection = 'followers' | 'following';
export const FOLLOWS_PAGE_SIZE = 30;

/** Perfiles públicos sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class ProfilesApi {
  private readonly profiles = inject(ProfilesService);

  mine(): Observable<Profile> {
    return this.profiles.getMyProfile();
  }

  save(body: UpdateProfileRequest): Observable<Profile> {
    return this.profiles.saveMyProfile({ body });
  }

  byHandle(handle: string): Observable<PublicProfile> {
    return this.profiles.getPublicProfile({ handle });
  }

  followStatus(handle: string): Observable<FollowStatus> {
    return this.profiles.getFollowStatus({ handle });
  }

  follow(handle: string): Observable<void> {
    return this.profiles.followProfile({ handle });
  }

  unfollow(handle: string): Observable<void> {
    return this.profiles.unfollowProfile({ handle });
  }

  /** Seguidores (`followers`) o seguidos (`following`) de un perfil, por páginas. */
  follows(
    handle: string,
    direction: FollowDirection,
    cursor?: string,
  ): Observable<ProfileSummaryPage> {
    const params = { handle, limit: FOLLOWS_PAGE_SIZE, ...(cursor ? { cursor } : {}) };
    return direction === 'followers'
      ? this.profiles.listFollowers(params)
      : this.profiles.listFollowing(params);
  }
}
