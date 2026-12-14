import { Directive, input } from '@angular/core';
import type { FormControl } from '@angular/forms';
import type { FieldDefinition } from '@gestocolecciones/contracts';
import { EMPTY_LOOKUPS, type DynamicFormLookups } from '../field-type';

/**
 * Entradas comunes de los componentes de campo. La etiqueta y el mensaje de error los pinta
 * el formulario dinámico; el componente solo enlaza el control y los atributos de accesibilidad.
 */
@Directive()
export abstract class DynamicFieldBase<T> {
  readonly field = input.required<FieldDefinition>();
  readonly control = input.required<FormControl<T>>();
  readonly inputId = input.required<string>();
  /** Id del mensaje de error, para `aria-describedby`. */
  readonly describedBy = input<string | null>(null);
  readonly invalid = input(false);
  readonly lookups = input<DynamicFormLookups>(EMPTY_LOOKUPS);
}
