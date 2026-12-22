import type {
  DataType,
  FieldConstraints,
  FieldDefinition,
  FieldOption,
} from '../field-definition.js';

/**
 * Atajos para declarar los campos de un tipo de colección con sus claves de traducción bajo
 * `prefix` (`collectionTypes.<tipo>`). Los comparten todas las definiciones.
 */
export function fieldBuilders(prefix: string) {
  const field = (
    key: string,
    dataType: DataType,
    extra: { required?: boolean; constraints?: FieldConstraints; promoted?: boolean } = {},
  ): FieldDefinition => ({
    key,
    labelKey: `${prefix}.fields.${key}`,
    dataType,
    required: extra.required ?? false,
    ...(extra.constraints ? { constraints: extra.constraints } : {}),
    ...(extra.promoted ? { promoted: true } : {}),
  });

  /** Campo select o multiselect cuyas opciones se traducen con `options.<lista>.<valor>`. */
  const choice = (
    key: string,
    list: string,
    values: readonly string[],
    extra: { required?: boolean; multiple?: boolean } = {},
  ): FieldDefinition => ({
    ...field(key, extra.multiple ? 'multiselect' : 'select', extra),
    options: values.map((value) => ({ value, labelKey: `${prefix}.options.${list}.${value}` })),
  });

  /** Plantilla de campo personalizado sugerida (etiqueta y opciones en `templates.<clave>`). */
  const template = (
    key: string,
    dataType: DataType,
    extra: { constraints?: FieldConstraints; options?: readonly string[] } = {},
  ): FieldDefinition => ({
    key,
    labelKey: `${prefix}.templates.${key}.label`,
    dataType,
    required: false,
    ...(extra.constraints ? { constraints: extra.constraints } : {}),
    ...(extra.options
      ? {
          options: extra.options.map((value) => ({
            value,
            labelKey: `${prefix}.templates.${key}.options.${value}`,
          })),
        }
      : {}),
  });

  const shortText = (key: string, maxLength = 100): FieldDefinition =>
    field(key, 'text', { constraints: { maxLength } });

  /** Texto sensible: identifica la unidad concreta y no se comparte nunca. */
  const privateText = (key: string, maxLength = 100): FieldDefinition => ({
    ...shortText(key, maxLength),
    private: true,
  });

  const conditionOptions = (list: string, values: readonly string[]): FieldOption[] =>
    values.map((value) => ({ value, labelKey: `${prefix}.condition.${list}.${value}` }));

  /** Dato de la ficha de la obra (etiqueta en `facts.<clave>`). */
  const fact = (
    key: string,
    dataType: DataType,
    extra: Pick<FieldDefinition, 'constraints' | 'numberFormat'> = {},
  ): FieldDefinition => ({
    key,
    labelKey: `${prefix}.facts.${key}`,
    dataType,
    required: false,
    ...extra,
  });

  /** Lista de nombres de la ficha (géneros, autores...), con cotas holgadas. */
  const factList = (key: string): FieldDefinition =>
    fact(key, 'textList', { constraints: { maxItems: 200, maxLength: 500 } });

  /** Dato de la ficha con valores conocidos, que se traducen con `options.<lista>.<valor>`. */
  const factChoice = (
    key: string,
    list: string,
    values: readonly string[],
    extra: { multiple?: boolean } = {},
  ): FieldDefinition => ({
    ...fact(key, extra.multiple ? 'multiselect' : 'select'),
    options: values.map((value) => ({ value, labelKey: `${prefix}.options.${list}.${value}` })),
  });

  /** Filtro del buscador (etiqueta en `search.<clave>`). */
  const searchFilter = (
    key: string,
    dataType: DataType,
    extra: Pick<FieldDefinition, 'constraints' | 'numberFormat'> = {},
  ): FieldDefinition => ({
    key,
    labelKey: `${prefix}.search.${key}`,
    dataType,
    required: false,
    ...extra,
  });

  return {
    searchFilter,
    factChoice,
    fact,
    factList,
    field,
    choice,
    template,
    shortText,
    privateText,
    conditionOptions,
  };
}
