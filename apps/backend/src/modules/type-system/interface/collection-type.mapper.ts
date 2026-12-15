import type { CollectionType } from '@gestocolecciones/contracts';
import type { CollectionTypeDefinition } from '../domain/collection-type-definition.js';
import type { FieldDefinition } from '../domain/field-definition.js';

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
      fields: kind.fields.map(toFieldDto),
    })),
    customFieldTemplates: (type.customFieldTemplates ?? []).map(toFieldDto),
  };
}

function toFieldDto(field: FieldDefinition): CollectionType['kinds'][number]['fields'][number] {
  return {
    key: field.key,
    labelKey: field.labelKey,
    dataType: field.dataType,
    required: field.required,
    ...(field.options
      ? { options: field.options.map(({ value, labelKey }) => ({ value, labelKey })) }
      : {}),
    ...(field.constraints ? { constraints: { ...field.constraints } } : {}),
    ...(field.private ? { private: true } : {}),
  };
}
