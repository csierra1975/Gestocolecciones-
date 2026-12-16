import { MAX_SETS } from '@gestocolecciones/contracts';
import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import {
  CollectionSet,
  type SaveSetProps,
  type SetEntryProps,
  type SetProgress,
} from '../domain/collection-set.js';
import type { Holdings, SetRepository } from './ports/ports.js';

export interface SetView {
  readonly set: CollectionSet;
  readonly entries: readonly (SetEntryProps & { owned: boolean })[];
  readonly progress: SetProgress;
}

const setNotFound = () => new NotFoundError('set_not_found');
const collectionNotFound = () => new NotFoundError('collection_not_found');

async function viewOf(set: CollectionSet, holdings: Holdings): Promise<SetView> {
  const owned = (await holdings.ownedIn(set.ownerId, set.collectionId)) ?? [];
  return { set, ...set.progressAgainst(owned) };
}

export class CreateSet {
  constructor(
    private readonly sets: SetRepository,
    private readonly holdings: Holdings,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: SaveSetProps & { userId: string; collectionId: string },
  ): Promise<Result<SetView, ValidationError | NotFoundError | ConflictError>> {
    const owned = await this.holdings.ownedIn(command.userId, command.collectionId);
    if (!owned) return err(collectionNotFound());
    const set = CollectionSet.create({
      id: this.ids.next(),
      ownerId: command.userId,
      collectionId: command.collectionId,
      name: command.name,
      entries: command.entries,
      now: this.clock.now(),
    });
    if (!set.ok) return set;
    if ((await this.sets.countByOwner(command.userId)) >= MAX_SETS) {
      return err(new ConflictError('too_many_sets'));
    }
    await this.sets.insert(set.value);
    return ok(await viewOf(set.value, this.holdings));
  }
}

export class UpdateSet {
  constructor(
    private readonly sets: SetRepository,
    private readonly holdings: Holdings,
  ) {}

  async execute(
    command: SaveSetProps & { userId: string; setId: string },
  ): Promise<Result<SetView, ValidationError | NotFoundError>> {
    const found = await this.sets.findOwned(command.setId, command.userId);
    if (!found) return err(setNotFound());
    const replaced = found.replace(command);
    if (!replaced.ok) return replaced;
    await this.sets.save(replaced.value);
    return ok(await viewOf(replaced.value, this.holdings));
  }
}

export class GetSet {
  constructor(
    private readonly sets: SetRepository,
    private readonly holdings: Holdings,
  ) {}

  async execute(query: { userId: string; setId: string }): Promise<Result<SetView, NotFoundError>> {
    const found = await this.sets.findOwned(query.setId, query.userId);
    return found ? ok(await viewOf(found, this.holdings)) : err(setNotFound());
  }
}

export class ListSets {
  constructor(
    private readonly sets: SetRepository,
    private readonly holdings: Holdings,
  ) {}

  async execute(query: { userId: string }): Promise<SetView[]> {
    const sets = await this.sets.listByOwner(query.userId);
    return Promise.all(sets.map((set) => viewOf(set, this.holdings)));
  }
}

export class DeleteSet {
  constructor(private readonly sets: SetRepository) {}

  async execute(command: { userId: string; setId: string }): Promise<Result<void, NotFoundError>> {
    return (await this.sets.deleteOwned(command.setId, command.userId))
      ? ok(undefined)
      : err(setNotFound());
  }
}

/** Si alguno de los sets de una persona está completo. Lo usa achievements. */
export class HasCompletedSet {
  constructor(
    private readonly sets: SetRepository,
    private readonly holdings: Holdings,
  ) {}

  async execute(query: { userId: string }): Promise<boolean> {
    for (const set of await this.sets.listByOwner(query.userId)) {
      const { progress } = await viewOf(set, this.holdings);
      if (progress.total > 0 && progress.owned >= progress.total) return true;
    }
    return false;
  }
}
