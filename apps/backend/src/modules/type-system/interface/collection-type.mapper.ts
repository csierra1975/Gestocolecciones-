import type { CollectionType } from '@gestocolecciones/contracts';
import type { CollectionTypeDefinition } from '../domain/collection-type-definition.js';
import { STANDARD_GRADES } from '../domain/condition-scales.js';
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
        grades: [...(kind.condition.grades ?? STANDARD_GRADES)],
        professionalGrading: kind.condition.professionalGrading ?? false,
      },
      fields: kind.fields.map(toFieldDto),
    })),
    work: type.work
      ? {
          kind: type.work.kind,
          facts: type.work.facts.map(toFieldDto),
          searchFilters: type.work.searchFilters.map(toFieldDto),
          identifyBy: [...(type.work.identifyBy ?? [])],
          groupings: [...(type.work.groupings ?? [])],
          cover: { ratio: type.work.cover.ratio, crop: type.work.cover.crop },
        }
      : null,
    marketEstimate: type.marketEstimate ?? true,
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
    ...(field.numberFormat ? { numberFormat: field.numberFormat } : {}),
  };
}
