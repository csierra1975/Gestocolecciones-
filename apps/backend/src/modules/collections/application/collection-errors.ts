import { ConflictError, NotFoundError } from '../../../shared-kernel/domain/domain-error.js';

/** Ni existe ni se revela si es de otro usuario: siempre 404. */
export const collectionNotFound = (): NotFoundError => new NotFoundError('collection_not_found');

export const collectionVersionConflict = (): ConflictError =>
  new ConflictError('collection_version_conflict');

export const itemNotFound = (): NotFoundError => new NotFoundError('item_not_found');

export const itemVersionConflict = (): ConflictError => new ConflictError('item_version_conflict');

/** El ítem está reservado por un acuerdo abierto (ADR 074). */
export const itemLocked = (): ConflictError => new ConflictError('item_locked');
