import type { NotificationType } from './notification.js';

export interface NotificationPreferencesProps {
  readonly userId: string;
  readonly emailNewFollower: boolean;
  readonly emailNewComment: boolean;
  readonly updatedAt: Date;
}

/** Qué avisos llegan además por email. Sin fila guardada, todo desactivado (ADR 048). */
export class NotificationPreferences {
  private constructor(private readonly props: NotificationPreferencesProps) {}

  static defaults(userId: string, now: Date): NotificationPreferences {
    return new NotificationPreferences({
      userId,
      emailNewFollower: false,
      emailNewComment: false,
      updatedAt: now,
    });
  }

  static restore(props: NotificationPreferencesProps): NotificationPreferences {
    return new NotificationPreferences({ ...props });
  }

  with(
    change: { emailNewFollower: boolean; emailNewComment: boolean },
    now: Date,
  ): NotificationPreferences {
    return new NotificationPreferences({ ...this.props, ...change, updatedAt: now });
  }

  wantsEmailFor(type: NotificationType): boolean {
    // Los avisos de la lista de deseos y de préstamos todavía no tienen correo (ADR 049, 050).
    if (type === 'wishlist_match' || type === 'loan_overdue' || type === 'achievement_unlocked') {
      return false;
    }
    return type === 'new_follower' ? this.props.emailNewFollower : this.props.emailNewComment;
  }

  toProps(): NotificationPreferencesProps {
    return { ...this.props };
  }
}
