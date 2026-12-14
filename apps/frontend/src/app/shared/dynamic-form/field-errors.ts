import type { AbstractControl } from '@angular/forms';

/** Errores de los validadores (locales o del backend) con traducción en `fieldErrors.*`. */
const ERROR_KEYS: Readonly<Partial<Record<string, string>>> = {
  required: 'required',
  maxlength: 'too_long',
  too_long: 'too_long',
  too_big: 'out_of_range',
  too_small: 'out_of_range',
  min: 'out_of_range',
  max: 'out_of_range',
  integer: 'not_integer',
  url: 'invalid_url',
  maxItems: 'too_many',
  too_many: 'too_many',
  invalid_value: 'invalid_option',
  unknown_platform: 'unknown_platform',
  invalid_date: 'invalid_date',
  invalid_currency: 'invalid_currency',
  invalid_amount: 'invalid_amount',
};

/** Clave de traducción de un código de error de campo. */
export function fieldErrorKeyFor(code: string): string {
  return `fieldErrors.${ERROR_KEYS[code] ?? 'invalid'}`;
}

/**
 * Error que mostrar bajo un campo dinámico: primero el local (tras tocarlo o enviar) y luego
 * el que devolvió el backend para ese campo.
 */
export function dynamicFieldError(
  control: AbstractControl,
  submitted: boolean,
  serverCode: string | undefined,
): string | null {
  if (control.errors && (control.touched || submitted)) {
    const [first = 'invalid'] = Object.keys(control.errors);
    return fieldErrorKeyFor(first);
  }
  return serverCode ? fieldErrorKeyFor(serverCode) : null;
}
