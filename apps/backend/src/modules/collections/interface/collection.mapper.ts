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
    customFields: collection.customFields.map((field) => ({
      key: field.key,
      label: field.label,
      dataType: field.dataType,
      required: field.required,
      ...(field.options
        ? { options: field.options.map(({ value, label }) => ({ value, label })) }
        : {}),
      ...(field.constraints ? { constraints: { ...field.constraints } } : {}),
    })),
    version: collection.version,
    createdAt: collection.createdAt.toISOString(),
    updatedAt: collection.updatedAt.toISOString(),
  };
}
