import type { Profile } from '../../domain/profile.js';

/** Persistencia de los perfiles. */
export interface ProfileRepository {
  findByUserId(userId: string): Promise<Profile | null>;
  /** Por alias ya normalizado (sin distinguir mayúsculas). */
  findByHandle(handle: string): Promise<Profile | null>;
  findByUserIds(userIds: readonly string[]): Promise<readonly Profile[]>;
  /** Guarda el perfil; devuelve false si otra persona ya tiene ese alias. */
  save(profile: Profile): Promise<boolean>;
}

export const PROFILE_REPOSITORY = Symbol('ProfileRepository');
