export const NOTIFICATION_TYPES = ['new_follower', 'new_comment'] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export interface NotificationPayload {
  readonly actor: { readonly handle: string; readonly displayName: string | null };
  readonly collectionId: string | null;
  readonly itemId: string | null;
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
