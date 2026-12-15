import type { ProfileRepository } from '../application/ports/profile-repository.js';
import { Profile, type ProfileProps } from '../domain/profile.js';

/** Repositorio en memoria con la misma semántica que el de PostgreSQL. */
export class InMemoryProfileRepository implements ProfileRepository {
  private readonly profiles = new Map<string, ProfileProps>();

  findByUserId(userId: string): Promise<Profile | null> {
    const props = this.profiles.get(userId);
    return Promise.resolve(props ? Profile.restore(props) : null);
  }

  findByHandle(handle: string): Promise<Profile | null> {
    const wanted = handle.toLowerCase();
    const props = [...this.profiles.values()].find((p) => p.handle.toLowerCase() === wanted);
    return Promise.resolve(props ? Profile.restore(props) : null);
  }

  findByUserIds(userIds: readonly string[]): Promise<readonly Profile[]> {
    return Promise.resolve(
      userIds.flatMap((id) => {
        const props = this.profiles.get(id);
        return props ? [Profile.restore(props)] : [];
      }),
    );
  }

  save(profile: Profile): Promise<boolean> {
    const props = profile.toProps();
    const owner = [...this.profiles.values()].find(
      (p) => p.handle.toLowerCase() === props.handle.toLowerCase(),
    );
    if (owner && owner.userId !== props.userId) return Promise.resolve(false);
    this.profiles.set(props.userId, props);
    return Promise.resolve(true);
  }
}
