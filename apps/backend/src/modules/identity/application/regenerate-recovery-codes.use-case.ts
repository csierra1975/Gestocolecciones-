import { ConflictError, NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { TotpFactorRepository } from './ports/totp-factor-repository.js';
import type { UserRepository } from './ports/user-repository.js';
import type { RecoveryCodeIssuer } from './recovery-code-issuer.js';
import type { TwoFactorGuard, TwoFactorSettingsError } from './two-factor-guard.js';

export interface RegenerateRecoveryCodesCommand {
  readonly userId: string;
  readonly code: string;
  readonly ip: string | null;
}

/** Sustituye los códigos de recuperación por diez nuevos. Exige un código válido. */
export class RegenerateRecoveryCodes {
  constructor(
    private readonly users: UserRepository,
    private readonly factors: TotpFactorRepository,
    private readonly twoFactor: TwoFactorGuard,
    private readonly recoveryCodes: RecoveryCodeIssuer,
  ) {}

  async execute(
    command: RegenerateRecoveryCodesCommand,
  ): Promise<Result<{ recoveryCodes: string[] }, TwoFactorSettingsError>> {
    const factor = await this.factors.findByUser(command.userId);
    if (!factor?.isConfirmed) {
      return err(new ConflictError('totp_not_enabled'));
    }
    const user = await this.users.findById(command.userId);
    if (!user) {
      return err(new NotFoundError('user_not_found'));
    }
    const checked = await this.twoFactor.check(user, command.code, command.ip);
    if (!checked.ok) {
      return checked;
    }
    return ok({ recoveryCodes: await this.recoveryCodes.issue(command.userId) });
  }
}
