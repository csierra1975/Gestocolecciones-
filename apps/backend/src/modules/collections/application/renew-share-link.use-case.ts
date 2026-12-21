import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import type { ConflictError, NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { Collection } from '../domain/collection.js';
import { collectionNotFound, collectionVersionConflict } from './collection-errors.js';
import type { CollectionRepository } from './ports/collection-repository.js';

export interface RenewShareLinkCommand {
  readonly userId: string;
  readonly collectionId: string;
  /** Versión que veía el cliente (If-Match). Sin ella, gana la última escritura. */
  readonly expectedVersion?: number;
}

/** Cambia el enlace secreto de una colección: el anterior deja de funcionar (ADR 081). */
export class RenewShareLink {
  constructor(
    private readonly collections: CollectionRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: RenewShareLinkCommand,
  ): Promise<Result<Collection, NotFoundError | ConflictError>> {
    const current = await this.collections.findOwned(command.collectionId, command.userId);
    if (!current) return err(collectionNotFound());
    if (command.expectedVersion !== undefined && command.expectedVersion !== current.version) {
      return err(collectionVersionConflict());
    }
    const renewed = current.renewShareLink(this.ids.next(), this.clock.now());
    if (!renewed.ok) return renewed;
    if (!(await this.collections.update(renewed.value))) return err(collectionVersionConflict());
    return ok(renewed.value);
  }
}
