import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { Profile } from '../api/generated/models/profile';
import type { PublicProfile } from '../api/generated/models/public-profile';
import type { UpdateProfileRequest } from '../api/generated/models/update-profile-request';
import { ProfilesService } from '../api/generated/services/profiles.service';

export type { Profile, PublicProfile, UpdateProfileRequest };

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
}
