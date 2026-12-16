import type { BlockChecker } from '../../../shared-kernel/application/ports/block-checker.js';
import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { DomainEventPublisher } from '../../../shared-kernel/application/ports/domain-event-publisher.js';
import {
  ConflictError,
  ForbiddenError,
  ValidationError,
  type NotFoundError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { normalizeHandle, type Profile } from '../domain/profile.js';
import type { FollowCreated } from '../domain/profile-events.js';
import type {
  FollowCounts,
  FollowCursor,
  FollowPage,
  FollowRepository,
} from './ports/follow-repository.js';
import type { ProfileRepository } from './ports/profile-repository.js';
import { profileNotFound } from './profile-use-cases.js';

/** Para seguir hace falta perfil propio: si no, nadie vería quién sigue. */
const profileRequired = (): ConflictError => new ConflictError('profile_required');
const cannotFollowSelf = (): ValidationError =>
  new ValidationError([{ path: 'handle', code: 'cannot_follow_self' }]);

async function findTarget(
  profiles: ProfileRepository,
  handle: string,
): Promise<Result<Profile, NotFoundError>> {
  const target = await profiles.findByHandle(normalizeHandle(handle));
  return target ? ok(target) : err(profileNotFound());
}

/** Seguir a un perfil por su alias. Es idempotente. Entre personas bloqueadas no se puede. */
export class FollowProfile {
  constructor(
    private readonly profiles: ProfileRepository,
    private readonly follows: FollowRepository,
    private readonly blocks: BlockChecker,
    private readonly clock: Clock,
    private readonly events: DomainEventPublisher,
  ) {}

  async execute(command: {
    userId: string;
    handle: string;
  }): Promise<Result<void, NotFoundError | ValidationError | ConflictError | ForbiddenError>> {
    const target = await findTarget(this.profiles, command.handle);
    if (!target.ok) return target;
    if (target.value.userId === command.userId) return err(cannotFollowSelf());
    if (await this.blocks.areBlocked(command.userId, target.value.userId)) {
      // Sin decir quién bloqueó a quién (ADR 057).
      return err(new ForbiddenError('interaction_not_allowed'));
    }
    const follower = await this.profiles.findByUserId(command.userId);
    if (!follower) return err(profileRequired());
    const now = this.clock.now();
    // Solo un seguimiento nuevo se anuncia: repetir la petición no avisa otra vez.
    if (await this.follows.add(command.userId, target.value.userId, now)) {
      const details = follower.toProps();
      const event: FollowCreated = {
        type: 'FollowCreated',
        occurredAt: now,
        followerId: command.userId,
        followeeId: target.value.userId,
        followerHandle: details.handle,
        followerDisplayName: details.displayName,
      };
      await this.events.publish([event]);
    }
    return ok(undefined);
  }
}

/** Dejar de seguir. Es idempotente: no seguirle ya no es un error. */
export class UnfollowProfile {
  constructor(
    private readonly profiles: ProfileRepository,
    private readonly follows: FollowRepository,
  ) {}

  async execute(command: { userId: string; handle: string }): Promise<Result<void, NotFoundError>> {
    const target = await findTarget(this.profiles, command.handle);
    if (!target.ok) return target;
    await this.follows.remove(command.userId, target.value.userId);
    return ok(undefined);
  }
}

/** Al bloquear, deja de haber seguimiento en ningún sentido (ADR 057). Es idempotente. */
export class SeverFollows {
  constructor(private readonly follows: FollowRepository) {}

  async execute(command: { firstId: string; secondId: string }): Promise<void> {
    await this.follows.remove(command.firstId, command.secondId);
    await this.follows.remove(command.secondId, command.firstId);
  }
}

/** Si la persona autenticada sigue a un perfil. */
export class GetFollowStatus {
  constructor(
    private readonly profiles: ProfileRepository,
    private readonly follows: FollowRepository,
  ) {}

  async execute(query: {
    userId: string;
    handle: string;
  }): Promise<Result<{ following: boolean }, NotFoundError>> {
    const target = await findTarget(this.profiles, query.handle);
    if (!target.ok) return target;
    return ok({ following: await this.follows.isFollowing(query.userId, target.value.userId) });
  }
}

/** Seguidores y seguidos de una persona, para su perfil público. */
export class GetFollowCounts {
  constructor(private readonly follows: FollowRepository) {}

  execute(query: { userId: string }): Promise<FollowCounts> {
    return this.follows.counts(query.userId);
  }
}

export interface ListFollowsQuery {
  readonly handle: string;
  /** `followers`: quién le sigue; `following`: a quién sigue. */
  readonly direction: 'followers' | 'following';
  readonly limit: number;
  readonly after?: FollowCursor;
}

/** Lista pública de seguidores o seguidos de un perfil. */
export class ListFollows {
  constructor(
    private readonly profiles: ProfileRepository,
    private readonly follows: FollowRepository,
  ) {}

  async execute(query: ListFollowsQuery): Promise<Result<FollowPage, NotFoundError>> {
    const target = await findTarget(this.profiles, query.handle);
    if (!target.ok) return target;
    const page = { limit: query.limit, ...(query.after ? { after: query.after } : {}) };
    return ok(
      query.direction === 'followers'
        ? await this.follows.followers(target.value.userId, page)
        : await this.follows.following(target.value.userId, page),
    );
  }
}

/** A quién sigue una persona (ids), para componer su feed. */
export class ListFollowees {
  constructor(private readonly follows: FollowRepository) {}

  execute(query: { userId: string }): Promise<readonly string[]> {
    return this.follows.followeeIds(query.userId);
  }
}
