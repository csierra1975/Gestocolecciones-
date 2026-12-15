import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import {
  ConflictError,
  NotFoundError,
  type ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { normalizeHandle, Profile, type ProfileDetails } from '../domain/profile.js';
import type { ProfileRepository } from './ports/profile-repository.js';

export const profileNotFound = (): NotFoundError => new NotFoundError('profile_not_found');
const handleTaken = (): ConflictError => new ConflictError('handle_taken');

/** El perfil de la persona autenticada (404 si aún no lo ha creado). */
export class GetMyProfile {
  constructor(private readonly profiles: ProfileRepository) {}

  async execute(query: { userId: string }): Promise<Result<Profile, NotFoundError>> {
    const profile = await this.profiles.findByUserId(query.userId);
    return profile ? ok(profile) : err(profileNotFound());
  }
}

/**
 * Crea o edita el perfil propio. El alias es único sin distinguir mayúsculas; si otra persona
 * lo tiene, 409 `handle_taken` (también si lo coge a la vez, por la restricción única).
 */
export class SaveMyProfile {
  constructor(
    private readonly profiles: ProfileRepository,
    private readonly clock: Clock,
  ) {}

  async execute(command: {
    userId: string;
    details: ProfileDetails;
  }): Promise<Result<Profile, ValidationError | ConflictError>> {
    const now = this.clock.now();
    const current = await this.profiles.findByUserId(command.userId);
    const profile = current
      ? current.edit(command.details, now)
      : Profile.create({ userId: command.userId, details: command.details, now });
    if (!profile.ok) return profile;
    const owner = await this.profiles.findByHandle(profile.value.handle);
    if (owner && owner.userId !== command.userId) return err(handleTaken());
    if (!(await this.profiles.save(profile.value))) return err(handleTaken());
    return ok(profile.value);
  }
}

/** Perfil público por alias: lo ve cualquiera, también sin cuenta. */
export class GetPublicProfile {
  constructor(private readonly profiles: ProfileRepository) {}

  async execute(query: { handle: string }): Promise<Result<Profile, NotFoundError>> {
    const profile = await this.profiles.findByHandle(normalizeHandle(query.handle));
    return profile ? ok(profile) : err(profileNotFound());
  }
}

/** Perfiles de varias personas a la vez (las que no tienen perfil no aparecen). */
export class FindProfiles {
  constructor(private readonly profiles: ProfileRepository) {}

  execute(query: { userIds: readonly string[] }): Promise<readonly Profile[]> {
    return this.profiles.findByUserIds([...new Set(query.userIds)]);
  }
}
