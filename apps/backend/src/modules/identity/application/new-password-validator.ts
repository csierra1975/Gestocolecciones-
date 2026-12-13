import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { checkPasswordPolicy } from '../domain/password-policy.js';
import type { BreachedPasswordChecker } from './ports/breached-password-checker.js';

/**
 * Servicio de aplicación que comprueba una contraseña nueva (registro y restablecimiento):
 * primero la política local y después, solo si la cumple, las filtraciones conocidas.
 */
export class NewPasswordValidator {
  constructor(private readonly breached: BreachedPasswordChecker) {}

  async validate(plain: string, path = 'password'): Promise<Result<void, ValidationError>> {
    const policy = checkPasswordPolicy(plain, path);
    if (!policy.ok) {
      return policy;
    }
    if (await this.breached.isBreached(plain)) {
      return err(new ValidationError([{ path, code: 'password_breached' }]));
    }
    return ok(undefined);
  }
}
