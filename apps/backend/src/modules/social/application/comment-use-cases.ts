import type { BlockChecker } from '../../../shared-kernel/application/ports/block-checker.js';
import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { DomainEventPublisher } from '../../../shared-kernel/application/ports/domain-event-publisher.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import type { RateLimiter } from '../../../shared-kernel/application/ports/rate-limiter.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  TooManyRequestsError,
  type ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { Comment, type TargetKind } from '../domain/comment.js';
import type { CommentPosted } from '../domain/social-events.js';
import type { CommentCursor, CommentRepository } from './ports/comment-repository.js';
import type { AuthorRef, Authors, Moderators, PublicTargets } from './ports/social-sources.js';

/** Cuentas con un perfil más reciente que esto tienen un límite más bajo. */
export const NEW_ACCOUNT_DAYS = 7;
export const NEW_ACCOUNT_COMMENTS = 3;
export const ESTABLISHED_COMMENTS = 20;
export const COMMENT_WINDOW_MS = 10 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;

export const targetNotFound = (): NotFoundError => new NotFoundError('target_not_found');
/** Entre personas bloqueadas no hay interacción; no se dice quién bloqueó a quién (ADR 057). */
export const interactionNotAllowed = (): ForbiddenError =>
  new ForbiddenError('interaction_not_allowed');

export interface CommentView {
  readonly comment: Comment;
  readonly author: AuthorRef;
}

/**
 * Comenta una colección o un ítem públicos. Hace falta perfil propio (para que el comentario
 * lleve alias) y el límite por persona es más bajo mientras la cuenta es nueva (ADR 039).
 */
export class PostComment {
  constructor(
    private readonly comments: CommentRepository,
    private readonly targets: PublicTargets,
    private readonly authors: Authors,
    private readonly blocks: BlockChecker,
    private readonly limiter: RateLimiter,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly events: DomainEventPublisher,
  ) {}

  async execute(command: {
    userId: string;
    kind: TargetKind;
    targetId: string;
    body: string;
  }): Promise<
    Result<
      CommentView,
      ValidationError | NotFoundError | ConflictError | ForbiddenError | TooManyRequestsError
    >
  > {
    const now = this.clock.now();
    const created = Comment.create({
      id: this.ids.next(),
      targetKind: command.kind,
      targetId: command.targetId,
      authorId: command.userId,
      rawBody: command.body,
      now,
    });
    if (!created.ok) {
      return created;
    }
    const [author] = await this.authors.find([command.userId]);
    if (!author) {
      return err(new ConflictError('profile_required'));
    }
    const target = await this.targets.locate(command.kind, command.targetId);
    if (!target) {
      return err(targetNotFound());
    }
    if (await this.blocks.areBlocked(command.userId, target.ownerId)) {
      return err(interactionNotAllowed());
    }
    const isNew = now.getTime() - author.since.getTime() < NEW_ACCOUNT_DAYS * DAY_MS;
    const decision = await this.limiter.hit(
      `comments:${command.userId}`,
      isNew ? NEW_ACCOUNT_COMMENTS : ESTABLISHED_COMMENTS,
      COMMENT_WINDOW_MS,
    );
    if (!decision.allowed) {
      return err(new TooManyRequestsError(Math.max(1, Math.ceil(decision.retryAfterMs / 1000))));
    }
    await this.comments.save(created.value);
    const event: CommentPosted = {
      type: 'CommentPosted',
      occurredAt: now,
      commentId: created.value.id,
      authorId: author.userId,
      authorHandle: author.handle,
      authorDisplayName: author.displayName,
      targetKind: command.kind,
      targetId: command.targetId,
      collectionId: target.collectionId,
      ownerId: target.ownerId,
    };
    await this.events.publish([event]);
    return ok({ comment: created.value, author });
  }
}

export interface CommentViewPage {
  readonly entries: readonly CommentView[];
  readonly next: CommentCursor | null;
}

/** Comentarios de un destino público, del más antiguo al más reciente. */
export class ListComments {
  constructor(
    private readonly comments: CommentRepository,
    private readonly targets: PublicTargets,
    private readonly authors: Authors,
  ) {}

  async execute(query: {
    kind: TargetKind;
    targetId: string;
    limit: number;
    after?: CommentCursor;
  }): Promise<Result<CommentViewPage, NotFoundError>> {
    if (!(await this.targets.isPublic(query.kind, query.targetId))) {
      return err(targetNotFound());
    }
    const page = await this.comments.page({
      kind: query.kind,
      targetId: query.targetId,
      limit: query.limit,
      ...(query.after ? { after: query.after } : {}),
    });
    const authors = await this.authors.find(page.comments.map((c) => c.authorId));
    const byId = new Map(authors.map((author) => [author.userId, author]));
    // Quien borró su perfil ya no sale: no hay a quién atribuir el comentario.
    const entries = page.comments.flatMap((comment) => {
      const author = byId.get(comment.authorId);
      return author ? [{ comment, author }] : [];
    });
    return ok({ entries, next: page.next });
  }
}

/**
 * Retira un comentario: lo puede hacer su autora o quien modera. El rol se relee en la base de
 * datos, no se toma del token (ADR 055). Repetirlo es inocuo.
 */
export class RemoveComment {
  constructor(
    private readonly comments: CommentRepository,
    private readonly moderators: Moderators,
    private readonly clock: Clock,
  ) {}

  async execute(command: {
    userId: string;
    commentId: string;
  }): Promise<Result<void, NotFoundError | ForbiddenError>> {
    const comment = await this.comments.findById(command.commentId);
    if (!comment || comment.isDeleted) {
      return err(new NotFoundError('comment_not_found'));
    }
    if (
      !comment.isAuthoredBy(command.userId) &&
      !(await this.moderators.isModerator(command.userId))
    ) {
      return err(new ForbiddenError('forbidden'));
    }
    await this.comments.save(comment.remove(this.clock.now()));
    return ok(undefined);
  }
}

/** Un comentario por su id (para que moderation pueda denunciarlo y retirarlo). */
export class FindComment {
  constructor(private readonly comments: CommentRepository) {}

  async execute(query: { commentId: string }): Promise<Comment | null> {
    return this.comments.findById(query.commentId);
  }
}
