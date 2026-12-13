import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';

/**
 * Política de contraseñas (OWASP ASVS 2.1): mínimo 12 caracteres, máximo 128 para acotar
 * el coste del hash, sin reglas de composición arbitrarias. Se cuentan puntos de código,
 * así que una contraseña con emojis o acentos mide lo que ve el usuario.
 */
export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 128;

export function checkPasswordPolicy(
  plain: string,
  path = 'password',
): Result<void, ValidationError> {
  const length = Array.from(plain).length;
  if (length < PASSWORD_MIN_LENGTH) {
    return err(new ValidationError([{ path, code: 'password_too_short' }]));
  }
  if (length > PASSWORD_MAX_LENGTH) {
    return err(new ValidationError([{ path, code: 'password_too_long' }]));
  }
  return ok(undefined);
}
