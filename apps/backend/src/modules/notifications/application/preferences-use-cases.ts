import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import { NotificationPreferences } from '../domain/notification-preferences.js';
import type { PreferencesRepository } from './ports/preferences-repository.js';

export class GetNotificationPreferences {
  constructor(
    private readonly preferences: PreferencesRepository,
    private readonly clock: Clock,
  ) {}

  async execute(query: { userId: string }): Promise<NotificationPreferences> {
    return (
      (await this.preferences.find(query.userId)) ??
      NotificationPreferences.defaults(query.userId, this.clock.now())
    );
  }
}

export class UpdateNotificationPreferences {
  constructor(
    private readonly preferences: PreferencesRepository,
    private readonly clock: Clock,
  ) {}

  async execute(command: {
    userId: string;
    emailNewFollower: boolean;
    emailNewComment: boolean;
  }): Promise<NotificationPreferences> {
    const now = this.clock.now();
    const current =
      (await this.preferences.find(command.userId)) ??
      NotificationPreferences.defaults(command.userId, now);
    const updated = current.with(
      { emailNewFollower: command.emailNewFollower, emailNewComment: command.emailNewComment },
      now,
    );
    await this.preferences.save(updated);
    return updated;
  }
}
