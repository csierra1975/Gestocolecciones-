import {
  TooManyRequestsError,
  type ConflictError,
  type NotFoundError,
  type ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { User } from '../domain/user.js';
import type { LoginThrottle } from './login-throttle.js';
import { invalidCodeError, type SecondFactorVerifier } from './second-factor-verifier.js';

/** Errores de las acciones de ajustes que piden un código del segundo factor. */
export type TwoFactorSettingsError =
  ValidationError | ConflictError | NotFoundError | TooManyRequestsError;

/**
 * Comprobación de un código del segundo factor con bloqueo progresivo por cuenta y por IP.
 * La usan el login y las acciones de ajustes que piden código, con los mismos contadores:
 * una sesión robada no da más intentos para adivinarlo.
 */
export class TwoFactorGuard {
  constructor(
    private readonly verifier: SecondFactorVerifier,
    private readonly throttle: LoginThrottle,
  ) {}

  async check(
    user: User,
    code: string,
    ip: string | null,
  ): Promise<Result<void, ValidationError | TooManyRequestsError>> {
    const attempt = { email: user.email.value, ip };
    const waitMs = await this.throttle.retryAfterMs(attempt);
    if (waitMs > 0) {
      return err(new TooManyRequestsError(Math.ceil(waitMs / 1000), 'login_locked'));
    }
    if (!(await this.verifier.verify(user.id, code))) {
      await this.throttle.recordFailure(attempt);
      return err(invalidCodeError());
    }
    await this.throttle.recordSuccess(attempt);
    return ok(undefined);
  }
}
