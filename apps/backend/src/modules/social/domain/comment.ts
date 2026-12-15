import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { COMMENT_MAX_LENGTH, sanitizeCommentBody } from './comment-body.js';

export const TARGET_KINDS = ['collections', 'items'] as const;
export type TargetKind = (typeof TARGET_KINDS)[number];

/** Quienes pueden retirar comentarios ajenos (ADR 038). */
const MODERATOR_ROLES: readonly string[] = ['moderator', 'admin'];

export interface CommentProps {
  readonly id: string;
  readonly targetKind: TargetKind;
  readonly targetId: string;
  readonly authorId: string;
  /** Markdown limitado ya saneado. */
  readonly body: string;
  readonly createdAt: Date;
  readonly deletedAt: Date | null;
}

/** Comentario sobre una colección o un ítem públicos. Se retira, no se edita ni se borra de verdad. */
export class Comment {
  private constructor(private readonly props: CommentProps) {}

  static create(input: {
    id: string;
    targetKind: TargetKind;
    targetId: string;
    authorId: string;
    rawBody: string;
    now: Date;
  }): Result<Comment, ValidationError> {
    const body = sanitizeCommentBody(input.rawBody);
    if (body.length === 0) {
      return err(new ValidationError([{ path: 'body', code: 'comment_empty' }]));
    }
    if (body.length > COMMENT_MAX_LENGTH) {
      return err(new ValidationError([{ path: 'body', code: 'comment_too_long' }]));
    }
    return ok(
      new Comment({
        id: input.id,
        targetKind: input.targetKind,
        targetId: input.targetId,
        authorId: input.authorId,
        body,
        createdAt: input.now,
        deletedAt: null,
      }),
    );
  }

  static restore(props: CommentProps): Comment {
    return new Comment({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get authorId(): string {
    return this.props.authorId;
  }

  get isDeleted(): boolean {
    return this.props.deletedAt !== null;
  }

  /** La autora o quien modera. */
  canBeRemovedBy(user: { userId: string; role: string }): boolean {
    return user.userId === this.props.authorId || MODERATOR_ROLES.includes(user.role);
  }

  /** Lo retira; repetirlo conserva la primera fecha. */
  remove(now: Date): Comment {
    return this.props.deletedAt ? this : new Comment({ ...this.props, deletedAt: now });
  }

  toProps(): CommentProps {
    return { ...this.props };
  }
}
