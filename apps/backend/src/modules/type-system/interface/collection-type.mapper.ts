import type { CollectionType } from '@gestocolecciones/contracts';
import type { CollectionTypeDefinition } from '../domain/collection-type-definition.js';

/** DTO explícito: solo lo que necesita el formulario dinámico. */
export function toCollectionTypeDto(type: CollectionTypeDefinition): CollectionType {
  return {
    id: type.id,
    version: type.version,
    labelKey: type.labelKey,
    kinds: type.kinds.map((kind) => ({
      kind: kind.kind,
      labelKey: kind.labelKey,
      condition: {
        components: kind.condition.components.map(({ value, labelKey }) => ({ value, labelKey })),
        defects: kind.condition.defects.map(({ value, labelKey }) => ({ value, labelKey })),
      },
      fields: kind.fields.map((field) => ({
        key: field.key,
        labelKey: field.labelKey,
        dataType: field.dataType,
        required: field.required,
        ...(field.options
          ? { options: field.options.map(({ value, labelKey }) => ({ value, labelKey })) }
          : {}),
        ...(field.constraints ? { constraints: { ...field.constraints } } : {}),
      })),
    })),
  };
}
