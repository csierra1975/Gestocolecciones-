import { eq, inArray } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import { isUniqueViolation } from '../../../../infrastructure/database/pg-errors.js';
import type { ProfileRepository } from '../../application/ports/profile-repository.js';
import { Profile } from '../../domain/profile.js';
import { profiles } from './profiles.schema.js';

/** Perfiles en PostgreSQL; el alias es `citext` con restricción única. */
export class DrizzleProfileRepository implements ProfileRepository {
  constructor(private readonly db: Database) {}

  async findByUserId(userId: string): Promise<Profile | null> {
    const [row] = await this.db.select().from(profiles).where(eq(profiles.userId, userId));
    return row ? Profile.restore(row) : null;
  }

  async findByHandle(handle: string): Promise<Profile | null> {
    const [row] = await this.db.select().from(profiles).where(eq(profiles.handle, handle));
    return row ? Profile.restore(row) : null;
  }

  async findByUserIds(userIds: readonly string[]): Promise<readonly Profile[]> {
    if (userIds.length === 0) return [];
    const rows = await this.db
      .select()
      .from(profiles)
      .where(inArray(profiles.userId, [...userIds]));
    return rows.map((row) => Profile.restore(row));
  }

  async save(profile: Profile): Promise<boolean> {
    const { userId, createdAt, ...changes } = profile.toProps();
    try {
      await this.db
        .insert(profiles)
        .values({ userId, createdAt, ...changes })
        .onConflictDoUpdate({ target: profiles.userId, set: changes });
      return true;
    } catch (error) {
      if (isUniqueViolation(error, 'profiles_handle_unique')) return false;
      throw error;
    }
  }
}
