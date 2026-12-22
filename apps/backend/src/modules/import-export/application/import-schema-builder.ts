import { itemStatusSchema } from '@gestocolecciones/contracts';
import type { Collection } from '../../collections/index.js';
import { STANDARD_GRADES, type CollectionTypeDefinition } from '../../type-system/index.js';
import type { AttributeColumn, ImportSchema } from '../domain/import-schema.js';
import { PlatformMatcher, type PlatformRef } from '../domain/platform-matcher.js';

/**
 * Valores por defecto de las celdas vacías por tipo y clase: un CSV de juegos rara vez dice
 * el formato, y casi siempre son copias físicas.
 */
const IMPORT_DEFAULTS: Readonly<Record<string, Record<string, Record<string, unknown>>>> = {
  videogames: { game: { format: 'physical' } },
};

/** Esquema de columnas de una colección: campos del tipo por clase y campos propios. */
export function schemaOf(
  type: CollectionTypeDefinition,
  collection: Collection,
  platforms: readonly PlatformRef[],
): ImportSchema {
  const attributes = new Map<string, AttributeColumn>();
  for (const kind of type.kinds) {
    for (const field of kind.fields) {
      const known = attributes.get(field.key);
      attributes.set(field.key, {
        key: field.key,
        dataType: field.dataType,
        ...(field.options ? { options: field.options.map((o) => ({ value: o.value })) } : {}),
        kinds: [...(known?.kinds ?? []), kind.kind],
      });
    }
  }
  const [firstKind] = type.kinds;
  return {
    kinds: type.kinds.map((kind) => kind.kind),
    defaultKind: firstKind?.kind ?? '',
    defaults: IMPORT_DEFAULTS[type.id] ?? {},
    attributes: [...attributes.values()],
    customFields: collection.customFields.map((field) => ({
      key: field.key,
      label: field.label,
      dataType: field.dataType,
      ...(field.options
        ? { options: field.options.map((o) => ({ value: o.value, label: o.label })) }
        : {}),
    })),
    currency: collection.currency,
    statuses: itemStatusSchema.options,
    conditionGrades: [
      ...new Set(type.kinds.flatMap((kind) => kind.condition.grades ?? STANDARD_GRADES)),
    ],
    platforms: new PlatformMatcher(platforms),
  };
}
