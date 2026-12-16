export const NOTIFICATION_TYPES = [
  'new_follower',
  'new_comment',
  'wishlist_match',
  'loan_overdue',
  'achievement_unlocked',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];
/** Avisos que pueden llegar también por correo (ADR 048). */
export type EmailableNotificationType = Exclude<
  NotificationType,
  'wishlist_match' | 'loan_overdue' | 'achievement_unlocked'
>;

export interface NotificationPayload {
  readonly actor: { readonly handle: string; readonly displayName: string | null };
  readonly collectionId: string | null;
  readonly itemId: string | null;
  /** En `wishlist_match`, el anuncio que encaja con un deseo; en `loan_overdue`, el título del ítem. */
  readonly adId?: string | null;
  readonly adTitle?: string | null;
  /** En `achievement_unlocked`, el código del logro. */
  readonly achievement?: string | null;
}

export interface NotificationProps {
  readonly id: string;
  readonly recipientId: string;
  readonly type: NotificationType;
  readonly payload: NotificationPayload;
  /** Evento del outbox que lo originó: junto con la destinataria, garantiza no duplicarlo. */
  readonly outboxEventId: string;
  readonly createdAt: Date;
  readonly readAt: Date | null;
}

/** Un aviso para una persona. Se crea sin leer. */
export class Notification {
  private constructor(private readonly props: NotificationProps) {}

  static create(input: Omit<NotificationProps, 'readAt'>): Notification {
    return new Notification({ ...input, readAt: null });
  }

  static restore(props: NotificationProps): Notification {
    return new Notification({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get recipientId(): string {
    return this.props.recipientId;
  }

  toProps(): NotificationProps {
    return { ...this.props };
  }
}
