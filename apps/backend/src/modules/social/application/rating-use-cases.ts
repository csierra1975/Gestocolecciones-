import type { BlockChecker } from '../../../shared-kernel/application/ports/block-checker.js';
import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { DomainEventPublisher } from '../../../shared-kernel/application/ports/domain-event-publisher.js';
import type { RateLimiter } from '../../../shared-kernel/application/ports/rate-limiter.js';
import {
  ForbiddenError,
  NotFoundError,
  TooManyRequestsError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { TargetKind } from '../domain/comment.js';
import type { RatingGiven } from '../domain/social-events.js';
import { dimensionsOf, isDimensionOf, isValidVote, publishableMedian } from '../domain/rating.js';
import { interactionNotAllowed, targetNotFound } from './comment-use-cases.js';
import type { RatingRepository } from './ports/rating-repository.js';
import type { PublicTargets } from './ports/social-sources.js';

export const RATINGS_PER_MINUTE = 30;

interface TargetQuery {
  readonly kind: TargetKind;
  readonly targetId: string;
}

const target = (q: TargetQuery) => ({ kind: q.kind, id: q.targetId });
const invalid = (path: string, code: string): ValidationError =>
  new ValidationError([{ path, code }]);

/**
 * Valora una dimensión de una colección o un ítem públicos, de 1 a 5. Un voto por persona y
 * dimensión (volver a votar lo cambia) y prohibido valorar lo propio (ADR 040).
 */
export class RateTarget {
  constructor(
    private readonly ratings: RatingRepository,
    private readonly targets: PublicTargets,
    private readonly blocks: BlockChecker,
    private readonly limiter: RateLimiter,
    private readonly clock: Clock,
    private readonly events: DomainEventPublisher,
  ) {}

  async execute(
    command: TargetQuery & { userId: string; dimension: string; value: number },
  ): Promise<
    Result<void, ValidationError | NotFoundError | ForbiddenError | TooManyRequestsError>
  > {
    if (!isDimensionOf(command.kind, command.dimension)) {
      return err(invalid('dimension', 'invalid_dimension'));
    }
    if (!isValidVote(command.value)) {
      return err(invalid('value', 'invalid_rating'));
    }
    const found = await this.targets.locate(command.kind, command.targetId);
    if (found === null) {
      return err(targetNotFound());
    }
    if (found.ownerId === command.userId) {
      return err(new ForbiddenError('cannot_rate_own'));
    }
    if (await this.blocks.areBlocked(command.userId, found.ownerId)) {
      return err(interactionNotAllowed());
    }
    const decision = await this.limiter.hit(
      `ratings:${command.userId}`,
      RATINGS_PER_MINUTE,
      60_000,
    );
    if (!decision.allowed) {
      return err(new TooManyRequestsError(Math.max(1, Math.ceil(decision.retryAfterMs / 1000))));
    }
    const now = this.clock.now();
    await this.ratings.upsert(
      command.userId,
      target(command),
      command.dimension,
      command.value,
      now,
    );
    const given: RatingGiven = {
      type: 'RatingGiven',
      occurredAt: now,
      userId: command.userId,
      targetKind: command.kind,
      targetId: command.targetId,
    };
    await this.events.publish([given]);
    return ok(undefined);
  }
}

/** Quita el voto de una dimensión. Idempotente. */
export class UnrateTarget {
  constructor(private readonly ratings: RatingRepository) {}

  async execute(
    command: TargetQuery & { userId: string; dimension: string },
  ): Promise<Result<void, ValidationError>> {
    if (!isDimensionOf(command.kind, command.dimension)) {
      return err(invalid('dimension', 'invalid_dimension'));
    }
    await this.ratings.remove(command.userId, target(command), command.dimension);
    return ok(undefined);
  }
}

export interface DimensionSummary {
  readonly dimension: string;
  readonly votes: number;
  /** `null` hasta tener votos suficientes. */
  readonly median: number | null;
}

/** Resumen de valoraciones de un destino público: todas sus dimensiones, con votos o sin ellos. */
export class GetRatings {
  constructor(
    private readonly ratings: RatingRepository,
    private readonly targets: PublicTargets,
  ) {}

  async execute(query: TargetQuery): Promise<Result<DimensionSummary[], NotFoundError>> {
    if (!(await this.targets.isPublic(query.kind, query.targetId))) {
      return err(targetNotFound());
    }
    const found = new Map(
      (await this.ratings.aggregates(target(query))).map((a) => [a.dimension, a]),
    );
    return ok(
      dimensionsOf(query.kind).map((dimension) => {
        const aggregate = found.get(dimension);
        const votes = aggregate?.votes ?? 0;
        return {
          dimension,
          votes,
          median: publishableMedian(votes, aggregate?.median ?? null),
        };
      }),
    );
  }
}

/** Lo que votó la persona autenticada. */
export class GetMyRatings {
  constructor(private readonly ratings: RatingRepository) {}

  mine(query: TargetQuery & { userId: string }): Promise<{ dimension: string; value: number }[]> {
    return this.ratings.mine(query.userId, target(query));
  }
}

/** En cuántas colecciones o ítems ha votado una persona. Lo usa achievements. */
export class CountRatingsGiven {
  constructor(private readonly ratings: RatingRepository) {}

  execute(query: { userId: string }): Promise<number> {
    return this.ratings.countTargetsRatedBy(query.userId);
  }
}
