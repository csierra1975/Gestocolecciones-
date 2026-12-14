import type { FieldDefinition } from '../../type-system/index.js';
import type { CustomField } from '../domain/custom-field.js';

/**
 * Un campo propio con la forma de los campos del tipo, para validarlo y filtrarlo con las
 * mismas reglas. La etiqueta es texto de la persona, no una clave de traducción.
 */
export function customFieldDefinition(field: CustomField): FieldDefinition {
  return {
    key: field.key,
    labelKey: field.label,
    dataType: field.dataType,
    required: field.required,
    ...(field.options
      ? {
          options: field.options.map((option) => ({ value: option.value, labelKey: option.label })),
        }
      : {}),
    ...(field.constraints ? { constraints: field.constraints } : {}),
  };
}
