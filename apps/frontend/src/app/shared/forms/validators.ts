import {
  Validators,
  type AbstractControl,
  type ValidationErrors,
  type ValidatorFn,
} from '@angular/forms';

/*
 * Envoltorios de los validadores de Angular como funciones flecha: los métodos estáticos de
 * `Validators` sueltos disparan `@typescript-eslint/unbound-method`.
 */

export const required: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  Validators.required(control);

export const email: ValidatorFn = (control: AbstractControl): ValidationErrors | null =>
  Validators.email(control);

export const minLength = (length: number): ValidatorFn => Validators.minLength(length);

export const maxLength = (length: number): ValidatorFn => Validators.maxLength(length);
