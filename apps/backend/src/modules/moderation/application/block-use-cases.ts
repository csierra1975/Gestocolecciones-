import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import { NotFoundError, ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { AuditLog } from './ports/audit-log.js';
import type { BlockRepository } from './ports/block-repository.js';
import type { Follows, People, PersonRef } from './ports/moderation-sources.js';
import type { Cursor } from './ports/report-repository.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';

const profileNotFound = () => new NotFoundError('profile_not_found');

/**
 * Bloquea a una persona por su alias. Repetirlo es inocuo. Además deja de haber seguimientos
 * entre las dos (ADR 057).
 */
export class BlockUser {
  constructor(
    private readonly blocks: BlockRepository,
    private readonly people: People,
    private readonly follows: Follows,
    private readonly clock: Clock,
  ) {}

  async execute(command: {
    userId: string;
    handle: string;
  }): Promise<Result<void, NotFoundError | ValidationError>> {
    const target = await this.people.findByHandle(command.handle);
    if (!target) {
      return err(profileNotFound());
    }
    if (target.userId === command.userId) {
      return err(new ValidationError([{ path: 'handle', code: 'cannot_block_self' }]));
    }
    await this.blocks.add(command.userId, target.userId, this.clock.now());
    await this.follows.sever(command.userId, target.userId);
    return ok(undefined);
  }
}

export class UnblockUser {
  constructor(
    private readonly blocks: BlockRepository,
    private readonly people: People,
  ) {}

  async execute(command: { userId: string; handle: string }): Promise<Result<void, NotFoundError>> {
    const target = await this.people.findByHandle(command.handle);
    if (!target) {
      return err(profileNotFound());
    }
    await this.blocks.remove(command.userId, target.userId);
    return ok(undefined);
  }
}

export class GetBlockStatus {
  constructor(
    private readonly blocks: BlockRepository,
    private readonly people: People,
  ) {}

  async execute(query: {
    userId: string;
    handle: string;
  }): Promise<Result<{ blocked: boolean }, NotFoundError>> {
    const target = await this.people.findByHandle(query.handle);
    if (!target) {
      return err(profileNotFound());
    }
    return ok({ blocked: await this.blocks.exists(query.userId, target.userId) });
  }
}

/** A quién bloquea una persona, el más reciente primero. */
export class ListBlocks {
  constructor(
    private readonly blocks: BlockRepository,
    private readonly people: People,
  ) {}

  async execute(query: {
    userId: string;
    limit: number;
    after?: Cursor;
  }): Promise<{ people: PersonRef[]; next: Cursor | null }> {
    const page = await this.blocks.page(query.userId, query.limit, query.after);
    const found = await this.people.find(page.items.map((row) => row.blockedId));
    const byId = new Map(found.map((person) => [person.userId, person]));
    // Quien borró su perfil ya no sale en la lista (el bloqueo sigue en pie).
    const people = page.items.flatMap((row) => byId.get(row.blockedId) ?? []);
    return { people, next: page.next };
  }
}

/** Si alguna de las dos personas bloquea a la otra: lo consulta `messaging`. */
export class AreBlocked {
  constructor(private readonly blocks: BlockRepository) {}

  execute(query: { firstId: string; secondId: string }): Promise<boolean> {
    return this.blocks.existsEitherWay(query.firstId, query.secondId);
  }
}

/** El diario de auditoría de moderación, solo para administración. */
export class ListAudit {
  constructor(
    private readonly log: AuditLog,
    private readonly people: People,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(query: { adminId: string; limit: number; after?: Cursor }) {
    await this.log.record({
      id: this.ids.next(),
      actorId: query.adminId,
      action: 'view_audit',
      reportId: null,
      createdAt: this.clock.now(),
    });
    const page = await this.log.page(query.limit, query.after);
    const found = await this.people.find(page.items.flatMap((e) => (e.actorId ? [e.actorId] : [])));
    const byId = new Map(found.map((person) => [person.userId, person]));
    return {
      entries: page.items.map((entry) => ({
        entry,
        actor: entry.actorId ? (byId.get(entry.actorId) ?? null) : null,
      })),
      next: page.next,
    };
  }
}
