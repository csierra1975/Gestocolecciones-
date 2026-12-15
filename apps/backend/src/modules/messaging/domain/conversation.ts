import { MESSAGE_PREVIEW_LENGTH } from '@gestocolecciones/contracts';

export interface ConversationProps {
  readonly id: string;
  /** Participantes ordenados (`userA < userB`): una sola conversación por pareja. */
  readonly userA: string;
  readonly userB: string;
  readonly lastMessageAt: Date;
  readonly lastSenderId: string;
  readonly lastPreview: string;
  readonly readAtA: Date | null;
  readonly readAtB: Date | null;
  readonly createdAt: Date;
}

/** Conversación entre dos personas. Lleva el último mensaje y hasta cuándo ha leído cada una. */
export class Conversation {
  private constructor(private readonly props: ConversationProps) {}

  /** Abre una conversación con su primer mensaje. */
  static open(input: {
    id: string;
    firstId: string;
    secondId: string;
    body: string;
    now: Date;
  }): Conversation {
    const [userA, userB] = [input.firstId, input.secondId].sort() as [string, string];
    return new Conversation({
      id: input.id,
      userA,
      userB,
      lastMessageAt: input.now,
      lastSenderId: input.firstId,
      lastPreview: Conversation.preview(input.body),
      // Quien escribe ya lo ha leído.
      readAtA: userA === input.firstId ? input.now : null,
      readAtB: userB === input.firstId ? input.now : null,
      createdAt: input.now,
    });
  }

  static restore(props: ConversationProps): Conversation {
    return new Conversation({ ...props });
  }

  static preview(body: string): string {
    return body.length > MESSAGE_PREVIEW_LENGTH
      ? `${body.slice(0, MESSAGE_PREVIEW_LENGTH - 1)}…`
      : body;
  }

  get id(): string {
    return this.props.id;
  }

  includes(userId: string): boolean {
    return this.props.userA === userId || this.props.userB === userId;
  }

  /** La otra persona. */
  otherThan(userId: string): string {
    return this.props.userA === userId ? this.props.userB : this.props.userA;
  }

  /** Registra un mensaje nuevo: quien lo envía lo da por leído. */
  withMessage(senderId: string, body: string, now: Date): Conversation {
    const isA = senderId === this.props.userA;
    return new Conversation({
      ...this.props,
      lastMessageAt: now,
      lastSenderId: senderId,
      lastPreview: Conversation.preview(body),
      readAtA: isA ? now : this.props.readAtA,
      readAtB: isA ? this.props.readAtB : now,
    });
  }

  markRead(userId: string, now: Date): Conversation {
    return userId === this.props.userA
      ? new Conversation({ ...this.props, readAtA: now })
      : new Conversation({ ...this.props, readAtB: now });
  }

  /** Hay algo de la otra persona que `userId` aún no ha visto. */
  isUnreadFor(userId: string): boolean {
    if (this.props.lastSenderId === userId) {
      return false;
    }
    const readAt = userId === this.props.userA ? this.props.readAtA : this.props.readAtB;
    return readAt === null || readAt < this.props.lastMessageAt;
  }

  toProps(): ConversationProps {
    return { ...this.props };
  }
}
