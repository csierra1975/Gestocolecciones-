import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import { ConflictError, type ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { isTotpCode } from '../domain/recovery-code.js';
import type { AccountMailer } from './ports/account-mailer.js';
import type { SecretCipher } from './ports/secret-cipher.js';
import type { Totp } from './ports/totp.js';
import type { TotpFactorRepository } from './ports/totp-factor-repository.js';
import type { UserRepository } from './ports/user-repository.js';
import type { RecoveryCodeIssuer } from './recovery-code-issuer.js';
import { invalidCodeError } from './second-factor-verifier.js';

export interface ConfirmTotpEnrollmentCommand {
  readonly userId: string;
  readonly code: string;
}

export type ConfirmTotpEnrollmentError = ValidationError | ConflictError;

/**
 * Segundo paso: un código válido de la app demuestra que el secreto quedó bien guardado.
 * Solo entonces se activa, se entregan los códigos de recuperación y se avisa por email.
 */
export class ConfirmTotpEnrollment {
  constructor(
    private readonly users: UserRepository,
    private readonly factors: TotpFactorRepository,
    private readonly totp: Totp,
    private readonly cipher: SecretCipher,
    private readonly recoveryCodes: RecoveryCodeIssuer,
    private readonly mailer: AccountMailer,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: ConfirmTotpEnrollmentCommand,
  ): Promise<Result<{ recoveryCodes: string[] }, ConfirmTotpEnrollmentError>> {
    const factor = await this.factors.findByUser(command.userId);
    if (!factor) {
      return err(new ConflictError('totp_enrollment_missing'));
    }
    if (factor.isConfirmed) {
      return err(new ConflictError('totp_already_enabled'));
    }
    const now = this.clock.now();
    const code = command.code.replace(/\s/g, '');
    const step = isTotpCode(code)
      ? this.totp.matchingStep(this.cipher.decrypt(factor.secretCiphertext), code, now)
      : null;
    if (step === null || !factor.confirm(step, now)) {
      return err(invalidCodeError());
    }
    await this.factors.save(factor);
    const recoveryCodes = await this.recoveryCodes.issue(command.userId);
    const user = await this.users.findById(command.userId);
    if (user) {
      await this.mailer.sendTwoFactorEnabled({ email: user.email, locale: user.locale });
    }
    return ok({ recoveryCodes });
  }
}
