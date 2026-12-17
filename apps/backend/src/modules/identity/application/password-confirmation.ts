import {
  TooManyRequestsError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { User } from '../domain/user.js';
import type { LoginThrottle } from './login-throttle.js';
import type { PasswordHasher } from './ports/password-hasher.js';

export const invalidPasswordError = (): ValidationError =>
  new ValidationError([{ path: 'password', code: 'invalid_password' }], 'invalid_password');

/**
 * Comprueba la contraseña actual en las acciones de ajustes que la piden (activar TOTP, añadir
 * una passkey). Usa los mismos contadores que el login: con una sesión robada no se pueden
 * probar contraseñas sin que cuenten para el bloqueo progresivo.
 */
export class PasswordConfirmation {
  constructor(
    private readonly hasher: PasswordHasher,
    private readonly throttle: LoginThrottle,
  ) {}

  async confirm(
    user: User,
    password: string,
    ip: string | null,
  ): Promise<Result<void, ValidationError | TooManyRequestsError>> {
    const attempt = { email: user.email.value, ip };
    const waitMs = await this.throttle.retryAfterMs(attempt);
    if (waitMs > 0) {
      return err(new TooManyRequestsError(Math.ceil(waitMs / 1000), 'login_locked'));
    }
    if (!(await this.hasher.verify(user.passwordHash, password))) {
      await this.throttle.recordFailure(attempt);
      return err(invalidPasswordError());
    }
    await this.throttle.recordSuccess(attempt);
    return ok(undefined);
  }
}
