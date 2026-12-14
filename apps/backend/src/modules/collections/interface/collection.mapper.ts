import type { Collection as CollectionDto } from '@gestocolecciones/contracts';
import type { Collection } from '../domain/collection.js';

/** DTO explícito: el propietario no se expone, siempre es el usuario autenticado. */
export function toCollectionDto(collection: Collection): CollectionDto {
  return {
    id: collection.id,
    typeId: collection.typeId,
    typeVersion: collection.typeVersion,
    name: collection.name,
    description: collection.description,
    currency: collection.currency,
    version: collection.version,
    createdAt: collection.createdAt.toISOString(),
    updatedAt: collection.updatedAt.toISOString(),
  };
}
