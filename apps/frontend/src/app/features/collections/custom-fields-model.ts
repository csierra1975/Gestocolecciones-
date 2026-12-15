import {
  FormArray,
  FormControl,
  FormGroup,
  Validators,
  type AbstractControl,
} from '@angular/forms';
import {
  customFieldDataTypeSchema,
  type CustomFieldDataType,
  type FieldDefinition,
} from '@gestocolecciones/contracts';
import type { Collection } from '../../data-access/api/generated/models/collection';
import type { UpdateCustomFieldsRequest } from '../../data-access/api/generated/models/update-custom-fields-request';

/*
 * Editor de campos propios de una colección. Cada campo es un grupo de controles; la clave y
 * el tipo de dato de un campo guardado no cambian (los valores de los ítems dependen de ellos).
 * Los límites son los del backend, que sigue siendo quien valida.
 */

export const MAX_CUSTOM_FIELDS = 30;
export const MAX_CUSTOM_OPTIONS = 50;
export const MAX_CUSTOM_LABEL_LENGTH = 60;

export const CUSTOM_FIELD_DATA_TYPES = customFieldDataTypeSchema.options;

type Constraints = UpdateCustomFieldsRequest['fields'][number]['constraints'];

export type OptionGroup = FormGroup<{
  value: FormControl<string | null>;
  label: FormControl<string>;
}>;

export type CustomFieldGroup = FormGroup<{
  key: FormControl<string | null>;
  label: FormControl<string>;
  dataType: FormControl<CustomFieldDataType>;
  required: FormControl<boolean>;
  /** Si su valor se ve cuando la colección se comparte. */
  public: FormControl<boolean>;
  constraints: FormControl<Constraints | null>;
  options: FormArray<OptionGroup>;
}>;

export type CustomFieldsForm = FormArray<CustomFieldGroup>;

/** Datos de partida de un campo: uno guardado, una plantilla ya traducida o uno nuevo. */
export interface CustomFieldDraft {
  readonly key?: string;
  readonly label: string;
  readonly dataType: CustomFieldDataType;
  readonly required?: boolean;
  readonly public?: boolean;
  readonly options?: readonly { readonly value?: string; readonly label: string }[];
  readonly constraints?: Constraints;
}

const labelValidators = [
  (control: AbstractControl) => Validators.required(control),
  Validators.maxLength(MAX_CUSTOM_LABEL_LENGTH),
];

export const isChoice = (dataType: CustomFieldDataType): boolean =>
  dataType === 'select' || dataType === 'multiselect';

/** Los importes son privados por defecto; el resto de campos, públicos (igual que la API). */
export const defaultFieldPublic = (dataType: CustomFieldDataType): boolean => dataType !== 'money';

export function optionGroup(option: { value?: string; label: string } = { label: '' }) {
  return new FormGroup({
    value: new FormControl<string | null>(option.value ?? null),
    label: new FormControl(option.label, { nonNullable: true, validators: labelValidators }),
  });
}

export function customFieldGroup(draft: CustomFieldDraft): CustomFieldGroup {
  const group: CustomFieldGroup = new FormGroup({
    key: new FormControl<string | null>(draft.key ?? null),
    label: new FormControl(draft.label, { nonNullable: true, validators: labelValidators }),
    dataType: new FormControl(draft.dataType, { nonNullable: true }),
    required: new FormControl(draft.required ?? false, { nonNullable: true }),
    public: new FormControl(draft.public ?? defaultFieldPublic(draft.dataType), {
      nonNullable: true,
    }),
    constraints: new FormControl<Constraints | null>(draft.constraints ?? null),
    options: new FormArray((draft.options ?? []).map((option) => optionGroup(option))),
  });
  // El tipo de un campo guardado no se puede cambiar.
  if (draft.key) group.controls.dataType.disable();
  // Los límites de una plantilla son de su tipo: si se cambia el tipo, dejan de valer.
  // Mientras la persona no lo toque, la visibilidad sigue el valor por defecto del tipo.
  group.controls.dataType.valueChanges.subscribe((dataType) => {
    group.controls.constraints.setValue(null);
    if (group.controls.public.pristine) {
      group.controls.public.setValue(defaultFieldPublic(dataType));
    }
  });
  return group;
}

export function customFieldsForm(collection: Collection | null): CustomFieldsForm {
  return new FormArray((collection?.customFields ?? []).map((field) => customFieldGroup(field)));
}

/**
 * Una plantilla del tipo convertida en campo nuevo: la persona la recibe con las etiquetas en
 * su idioma y a partir de ahí es suya (texto literal, editable).
 */
export function draftFromTemplate(
  template: FieldDefinition,
  translate: (key: string) => string,
): CustomFieldDraft | null {
  const dataType = CUSTOM_FIELD_DATA_TYPES.find((t) => t === template.dataType);
  if (!dataType) return null;
  const { maxLength, min, max, integer } = template.constraints ?? {};
  const constraints = Object.fromEntries(
    Object.entries({ maxLength, min, max, integer }).filter(([, v]) => v !== undefined),
  ) as Constraints;
  return {
    label: translate(template.labelKey),
    dataType,
    required: false,
    ...(template.options
      ? { options: template.options.map((o) => ({ label: translate(o.labelKey) })) }
      : {}),
    ...(Object.keys(constraints ?? {}).length > 0 ? { constraints } : {}),
  };
}

/** Cuerpo del PUT: la lista completa, en el orden de la pantalla. */
export function customFieldsRequest(form: CustomFieldsForm): UpdateCustomFieldsRequest {
  return {
    fields: form.controls.map((group) => {
      const { key, label, dataType, required, constraints, options } = group.getRawValue();
      return {
        ...(key ? { key } : {}),
        label: label.trim(),
        dataType,
        required,
        public: group.controls.public.value,
        ...(isChoice(dataType)
          ? {
              options: options.map((o) => ({
                ...(o.value ? { value: o.value } : {}),
                label: o.label.trim(),
              })),
            }
          : {}),
        ...(constraints && !isChoice(dataType) ? { constraints } : {}),
      };
    }),
  };
}
