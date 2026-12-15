import { eq } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { PreferencesRepository } from '../../application/ports/preferences-repository.js';
import { NotificationPreferences } from '../../domain/notification-preferences.js';
import { notificationPreferences } from './notifications.schema.js';

export class DrizzlePreferencesRepository implements PreferencesRepository {
  constructor(private readonly db: Database) {}

  async find(userId: string): Promise<NotificationPreferences | null> {
    const [row] = await this.db
      .select()
      .from(notificationPreferences)
      .where(eq(notificationPreferences.userId, userId))
      .limit(1);
    return row ? NotificationPreferences.restore({ ...row }) : null;
  }

  async save(preferences: NotificationPreferences): Promise<void> {
    const row = preferences.toProps();
    await this.db
      .insert(notificationPreferences)
      .values(row)
      .onConflictDoUpdate({
        target: notificationPreferences.userId,
        set: {
          emailNewFollower: row.emailNewFollower,
          emailNewComment: row.emailNewComment,
          updatedAt: row.updatedAt,
        },
      });
  }
}
