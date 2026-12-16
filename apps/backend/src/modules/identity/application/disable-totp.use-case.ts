import { ConflictError, NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { AccountMailer } from './ports/account-mailer.js';
import type { RecoveryCodeRepository } from './ports/recovery-code-repository.js';
import type { TotpFactorRepository } from './ports/totp-factor-repository.js';
import type { UserRepository } from './ports/user-repository.js';
import type { TwoFactorGuard, TwoFactorSettingsError } from './two-factor-guard.js';

export interface DisableTotpCommand {
  readonly userId: string;
  /** Código TOTP o de recuperación: con solo la sesión no se puede desactivar. */
  readonly code: string;
  readonly ip: string | null;
}

/** Desactiva la verificación en dos pasos, borra los códigos de recuperación y avisa. */
export class DisableTotp {
  constructor(
    private readonly users: UserRepository,
    private readonly factors: TotpFactorRepository,
    private readonly recoveryCodes: RecoveryCodeRepository,
    private readonly twoFactor: TwoFactorGuard,
    private readonly mailer: AccountMailer,
  ) {}

  async execute(command: DisableTotpCommand): Promise<Result<void, TwoFactorSettingsError>> {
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
    await this.factors.delete(command.userId);
    await this.recoveryCodes.deleteAll(command.userId);
    await this.mailer.sendTwoFactorDisabled({ email: user.email, locale: user.locale });
    return ok(undefined);
  }
}
