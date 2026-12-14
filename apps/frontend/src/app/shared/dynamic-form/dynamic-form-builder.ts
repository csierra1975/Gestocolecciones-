import { inject, Injectable } from '@angular/core';
import { FormControl, FormGroup } from '@angular/forms';
import type { FieldDefinition } from '@gestocolecciones/contracts';
import { EMPTY_LOOKUPS, type DynamicFormLookups } from './field-type';
import { FIELD_TYPE_REGISTRY } from './field-type-registry';

/** Grupo de controles de un formulario dinámico, uno por clave de campo. */
export type DynamicFormGroup = FormGroup<Record<string, FormControl<unknown>>>;

/** Valores para la API. En modo `patch`, un campo vaciado se envía como null para borrarlo. */
export type DynamicFormMode = 'create' | 'patch';

/**
 * Construye formularios reactivos a partir del esquema de campos que publica el backend y
 * convierte sus valores de vuelta al formato de la API, todo a través del registro de tipos.
 */
@Injectable({ providedIn: 'root' })
export class DynamicFormBuilder {
  private readonly registry = inject(FIELD_TYPE_REGISTRY);

  build(
    fields: readonly FieldDefinition[],
    initial: Readonly<Record<string, unknown>> = {},
    lookups: DynamicFormLookups = EMPTY_LOOKUPS,
  ): DynamicFormGroup {
    const controls: Record<string, FormControl<unknown>> = {};
    for (const field of fields) {
      const strategy = this.registry.get(field.dataType);
      controls[field.key] = new FormControl<unknown>(
        strategy.toFormValue(initial[field.key], lookups),
        { validators: strategy.validators(field) },
      );
    }
    return new FormGroup(controls);
  }

  value(
    fields: readonly FieldDefinition[],
    form: DynamicFormGroup,
    mode: DynamicFormMode = 'create',
    lookups: DynamicFormLookups = EMPTY_LOOKUPS,
  ): Record<string, unknown> {
    const result: Record<string, unknown> = {};
    for (const field of fields) {
      const control = form.get(field.key);
      if (control === null) continue;
      const value = this.registry.get(field.dataType).fromFormValue(control.value, lookups);
      if (value !== undefined) result[field.key] = value;
      else if (mode === 'patch') result[field.key] = null;
    }
    return result;
  }
}
