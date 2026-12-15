import type { PreferencesRepository } from '../application/ports/preferences-repository.js';
import { NotificationPreferences } from '../domain/notification-preferences.js';

export class InMemoryPreferencesRepository implements PreferencesRepository {
  private readonly rows = new Map<string, NotificationPreferences>();

  find(userId: string): Promise<NotificationPreferences | null> {
    const found = this.rows.get(userId);
    return Promise.resolve(found ? NotificationPreferences.restore(found.toProps()) : null);
  }

  save(preferences: NotificationPreferences): Promise<void> {
    this.rows.set(
      preferences.toProps().userId,
      NotificationPreferences.restore(preferences.toProps()),
    );
    return Promise.resolve();
  }
}
