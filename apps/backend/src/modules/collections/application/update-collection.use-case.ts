import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { DomainEventPublisher } from '../../../shared-kernel/application/ports/domain-event-publisher.js';
import type {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { Collection, CollectionChanges } from '../domain/collection.js';
import { collectionNotFound, collectionVersionConflict } from './collection-errors.js';
import type { CollectionRepository } from './ports/collection-repository.js';

export interface UpdateCollectionCommand {
  readonly userId: string;
  readonly collectionId: string;
  /** Versión que el cliente editó (If-Match). Sin ella, gana la última escritura. */
  readonly expectedVersion?: number;
  readonly changes: CollectionChanges;
}

/** Edita nombre, descripción, moneda o visibilidad. El tipo no se puede cambiar. */
export class UpdateCollection {
  constructor(
    private readonly collections: CollectionRepository,
    private readonly clock: Clock,
    private readonly events: DomainEventPublisher,
  ) {}

  async execute(
    command: UpdateCollectionCommand,
  ): Promise<Result<Collection, NotFoundError | ValidationError | ConflictError>> {
    const current = await this.collections.findOwned(command.collectionId, command.userId);
    if (!current) return err(collectionNotFound());
    if (command.expectedVersion !== undefined && command.expectedVersion !== current.version) {
      return err(collectionVersionConflict());
    }
    const edited = current.edit(command.changes, this.clock.now());
    if (!edited.ok) return edited;
    if (!(await this.collections.update(edited.value))) {
      return err(collectionVersionConflict());
    }
    await this.events.publish(edited.value.pullEvents());
    return ok(edited.value);
  }
}
