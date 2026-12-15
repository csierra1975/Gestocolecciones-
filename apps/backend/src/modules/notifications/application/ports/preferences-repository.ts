import type { NotificationPreferences } from '../../domain/notification-preferences.js';

export interface PreferencesRepository {
  /** `null` si la persona nunca las ha tocado (valen los valores por defecto). */
  find(userId: string): Promise<NotificationPreferences | null>;
  /** Inserta o actualiza. */
  save(preferences: NotificationPreferences): Promise<void>;
}

export const PREFERENCES_REPOSITORY = Symbol('PreferencesRepository');
