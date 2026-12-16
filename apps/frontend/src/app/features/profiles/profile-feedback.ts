import { ApiError } from '../../core/http/api-error';

/** Códigos de error de los perfiles con traducción en `errors.*`. */
const ERROR_CODES = new Set([
  'profile_not_found',
  'handle_taken',
  'interaction_not_allowed',
  'validation_failed',
  'network_error',
  'internal_error',
  'too_many_requests',
  'unexpected_error',
]);

export function toApiError(error: unknown): ApiError {
  return error instanceof ApiError ? error : new ApiError(0, 'unexpected_error');
}

export function profileErrorKey(code: string): string {
  return `errors.${ERROR_CODES.has(code) ? code : 'unexpected_error'}`;
}

/** Errores de campo del perfil con traducción en `fieldErrors.*`. */
const FIELD_ERRORS: Readonly<Partial<Record<string, string>>> = {
  required: 'required',
  minlength: 'handle_too_short',
  too_short: 'handle_too_short',
  maxlength: 'too_long',
  too_long: 'too_long',
  pattern: 'invalid_handle',
  invalid_handle: 'invalid_handle',
  invalid_format: 'invalid_handle',
  handle_reserved: 'handle_reserved',
  invalid_country: 'invalid_option',
};

export function profileFieldErrorKey(code: string): string {
  return `fieldErrors.${FIELD_ERRORS[code] ?? 'invalid'}`;
}
