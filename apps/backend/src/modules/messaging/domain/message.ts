import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { MESSAGE_MAX_LENGTH, sanitizeMessageBody } from './message-body.js';

export interface MessageProps {
  readonly id: string;
  readonly conversationId: string;
  readonly senderId: string;
  readonly body: string;
  readonly createdAt: Date;
}

export class Message {
  private constructor(private readonly props: MessageProps) {}

  static create(input: {
    id: string;
    conversationId: string;
    senderId: string;
    rawBody: string;
    now: Date;
  }): Result<Message, ValidationError> {
    const body = sanitizeMessageBody(input.rawBody);
    if (body.length === 0) {
      return err(new ValidationError([{ path: 'body', code: 'message_empty' }]));
    }
    if (body.length > MESSAGE_MAX_LENGTH) {
      return err(new ValidationError([{ path: 'body', code: 'message_too_long' }]));
    }
    return ok(
      new Message({
        id: input.id,
        conversationId: input.conversationId,
        senderId: input.senderId,
        body,
        createdAt: input.now,
      }),
    );
  }

  static restore(props: MessageProps): Message {
    return new Message({ ...props });
  }

  get id(): string {
    return this.props.id;
  }
  get senderId(): string {
    return this.props.senderId;
  }
  get body(): string {
    return this.props.body;
  }
  get createdAt(): Date {
    return this.props.createdAt;
  }

  toProps(): MessageProps {
    return { ...this.props };
  }
}
