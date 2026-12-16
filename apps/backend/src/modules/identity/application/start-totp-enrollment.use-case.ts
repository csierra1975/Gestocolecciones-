import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { TotpFactor } from '../domain/totp-factor.js';
import type { PasswordHasher } from './ports/password-hasher.js';
import type { SecretCipher } from './ports/secret-cipher.js';
import type { Totp } from './ports/totp.js';
import type { TotpFactorRepository } from './ports/totp-factor-repository.js';
import type { UserRepository } from './ports/user-repository.js';

export interface StartTotpEnrollmentCommand {
  readonly userId: string;
  readonly password: string;
}

export interface TotpEnrollment {
  /** En claro solo aquí, para que el usuario lo escanee o lo teclee. */
  readonly secret: string;
  readonly provisioningUri: string;
}

export type StartTotpEnrollmentError = ValidationError | ConflictError | NotFoundError;

export const invalidPasswordError = (): ValidationError =>
  new ValidationError([{ path: 'password', code: 'invalid_password' }], 'invalid_password');

/**
 * Primer paso para activar TOTP: pide la contraseña (quien tenga una sesión robada no puede
 * activarlo y dejar fuera al dueño) y genera un secreto pendiente de confirmar.
 */
export class StartTotpEnrollment {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly factors: TotpFactorRepository,
    private readonly totp: Totp,
    private readonly cipher: SecretCipher,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: StartTotpEnrollmentCommand,
  ): Promise<Result<TotpEnrollment, StartTotpEnrollmentError>> {
    const user = await this.users.findById(command.userId);
    if (!user) {
      return err(new NotFoundError('user_not_found'));
    }
    if (!(await this.hasher.verify(user.passwordHash, command.password))) {
      return err(invalidPasswordError());
    }
    const current = await this.factors.findByUser(user.id);
    if (current?.isConfirmed) {
      return err(new ConflictError('totp_already_enabled'));
    }
    const secret = this.totp.generateSecret();
    await this.factors.save(
      TotpFactor.enroll({
        userId: user.id,
        secretCiphertext: this.cipher.encrypt(secret),
        now: this.clock.now(),
      }),
    );
    return ok({ secret, provisioningUri: this.totp.provisioningUri(secret, user.email.value) });
  }
}
