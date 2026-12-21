import type { AbstractControl } from '@angular/forms';

/** Códigos de error de campo que tienen traducción en `fieldErrors.*`. */
const FIELD_ERROR_CODES = new Set([
  'required',
  'invalid_email',
  'password_too_short',
  'password_too_long',
  'password_breached',
  'passwords_mismatch',
]);

/** Códigos de error generales que tienen traducción en `errors.*`. */
const ERROR_CODES = new Set([
  'invalid_credentials',
  'email_not_verified',
  'login_locked',
  'too_many_requests',
  'invalid_token',
  'invalid_code',
  'invalid_password',
  'mfa_challenge_expired',
  'passkey_cancelled',
  'passkey_login_failed',
  'oauth_failed',
  'oauth_cancelled',
  'oauth_unavailable',
  'oauth_email_unverified',
  'oauth_account_exists',
  'oauth_identity_in_use',
  'oauth_already_linked',
  'oauth_ticket_invalid',
  'oauth_provider_not_found',
  'totp_already_enabled',
  'totp_not_enabled',
  'totp_enrollment_missing',
  'validation_failed',
  'network_error',
  'internal_error',
  'unexpected_error',
]);

/** Errores de los validadores de Angular traducidos a los mismos códigos que usa el backend. */
const VALIDATOR_CODES: Readonly<Partial<Record<string, string>>> = {
  required: 'required',
  email: 'invalid_email',
  minlength: 'password_too_short',
  maxlength: 'password_too_long',
  passwordsMismatch: 'passwords_mismatch',
};

/**
 * Clave de traducción del error que hay que mostrar bajo un campo, o null. Primero los errores
 * locales (tras tocar el campo o enviar) y después el que devolvió el backend para ese campo.
 */
export function fieldErrorKey(
  control: AbstractControl,
  submitted: boolean,
  serverCode: string | undefined,
): string | null {
  if (control.errors && (control.touched || submitted)) {
    const [first] = Object.keys(control.errors);
    return `fieldErrors.${(first && VALIDATOR_CODES[first]) ?? 'invalid'}`;
  }
  if (serverCode) {
    return `fieldErrors.${FIELD_ERROR_CODES.has(serverCode) ? serverCode : 'invalid'}`;
  }
  return null;
}

/** Clave de traducción del error general de la pantalla. */
export function errorKey(code: string): string {
  return `errors.${ERROR_CODES.has(code) ? code : 'unexpected_error'}`;
}

/** Solo rutas internas: evita redirecciones abiertas con `returnUrl=//evil.example`. */
export function safeReturnUrl(url: string | undefined): string {
  return url?.startsWith('/') && !url.startsWith('//') && !url.startsWith('/\\') ? url : '/';
}
