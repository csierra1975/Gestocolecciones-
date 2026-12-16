import type { BlockChecker } from '../../../shared-kernel/application/ports/block-checker.js';
import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { RateLimiter } from '../../../shared-kernel/application/ports/rate-limiter.js';
import {
  TooManyRequestsError,
  type ForbiddenError,
  type NotFoundError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { TargetKind } from '../domain/comment.js';
import { interactionNotAllowed, targetNotFound } from './comment-use-cases.js';
import type { LikeRepository } from './ports/like-repository.js';
import type { PublicTargets } from './ports/social-sources.js';

export const LIKES_PER_MINUTE = 60;

interface TargetQuery {
  readonly kind: TargetKind;
  readonly targetId: string;
}

const target = (q: TargetQuery) => ({ kind: q.kind, id: q.targetId });

/** Da me gusta a una colección o un ítem públicos. Idempotente y con límite por persona. */
export class LikeTarget {
  constructor(
    private readonly likes: LikeRepository,
    private readonly targets: PublicTargets,
    private readonly blocks: BlockChecker,
    private readonly limiter: RateLimiter,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: TargetQuery & { userId: string },
  ): Promise<Result<void, NotFoundError | ForbiddenError | TooManyRequestsError>> {
    const found = await this.targets.locate(command.kind, command.targetId);
    if (!found) {
      return err(targetNotFound());
    }
    if (await this.blocks.areBlocked(command.userId, found.ownerId)) {
      return err(interactionNotAllowed());
    }
    const decision = await this.limiter.hit(`likes:${command.userId}`, LIKES_PER_MINUTE, 60_000);
    if (!decision.allowed) {
      return err(new TooManyRequestsError(Math.max(1, Math.ceil(decision.retryAfterMs / 1000))));
    }
    await this.likes.add(command.userId, target(command), this.clock.now());
    return ok(undefined);
  }
}

/** Quita el me gusta. Idempotente; también sirve si el destino ya no es público. */
export class UnlikeTarget {
  constructor(private readonly likes: LikeRepository) {}

  async execute(command: TargetQuery & { userId: string }): Promise<void> {
    await this.likes.remove(command.userId, target(command));
  }
}

/** Cuántos me gusta tiene un destino público. */
export class GetLikeCount {
  constructor(
    private readonly likes: LikeRepository,
    private readonly targets: PublicTargets,
  ) {}

  async execute(query: TargetQuery): Promise<Result<{ count: number }, NotFoundError>> {
    if (!(await this.targets.isPublic(query.kind, query.targetId))) {
      return err(targetNotFound());
    }
    return ok({ count: await this.likes.count(target(query)) });
  }
}

/** Si la persona autenticada ya dio me gusta. */
export class GetLikeStatus {
  constructor(private readonly likes: LikeRepository) {}

  async execute(query: TargetQuery & { userId: string }): Promise<{ liked: boolean }> {
    return { liked: await this.likes.has(query.userId, target(query)) };
  }
}
