import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { Collection } from '../domain/collection.js';
import {
  defineCustomFields,
  type CustomFieldInput,
  type KeyGenerator,
} from '../domain/custom-field.js';
import { collectionNotFound, collectionVersionConflict } from './collection-errors.js';
import type { CollectionRepository } from './ports/collection-repository.js';

export interface UpdateCustomFieldsCommand {
  readonly userId: string;
  readonly collectionId: string;
  /** Versión que el cliente editó (If-Match). Sin ella, gana la última escritura. */
  readonly expectedVersion?: number;
  readonly fields: readonly CustomFieldInput[];
}

/**
 * Sustituye los campos personalizados de una colección por la lista recibida. Los valores
 * que los ítems tengan en campos quitados dejan de mostrarse y se descartan al editarlos.
 */
export class UpdateCustomFields {
  constructor(
    private readonly collections: CollectionRepository,
    private readonly nextKey: KeyGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: UpdateCustomFieldsCommand,
  ): Promise<Result<Collection, NotFoundError | ValidationError | ConflictError>> {
    const current = await this.collections.findOwned(command.collectionId, command.userId);
    if (!current) return err(collectionNotFound());
    if (command.expectedVersion !== undefined && command.expectedVersion !== current.version) {
      return err(collectionVersionConflict());
    }
    const fields = defineCustomFields(command.fields, current.customFields, this.nextKey);
    if (!fields.ok) return fields;
    const edited = current.withCustomFields(fields.value, this.clock.now());
    if (!(await this.collections.update(edited))) return err(collectionVersionConflict());
    return ok(edited);
  }
}
