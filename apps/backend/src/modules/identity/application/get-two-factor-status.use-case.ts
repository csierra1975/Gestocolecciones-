import type { RecoveryCodeRepository } from './ports/recovery-code-repository.js';
import type { TotpFactorRepository } from './ports/totp-factor-repository.js';

export interface TwoFactorStatus {
  readonly totpEnabled: boolean;
  readonly recoveryCodesRemaining: number;
}

/** Estado de la verificación en dos pasos de la cuenta autenticada. */
export class GetTwoFactorStatus {
  constructor(
    private readonly factors: TotpFactorRepository,
    private readonly recoveryCodes: RecoveryCodeRepository,
  ) {}

  async execute(query: { userId: string }): Promise<TwoFactorStatus> {
    const factor = await this.factors.findByUser(query.userId);
    if (!factor?.isConfirmed) {
      return { totpEnabled: false, recoveryCodesRemaining: 0 };
    }
    return {
      totpEnabled: true,
      recoveryCodesRemaining: await this.recoveryCodes.countUnused(query.userId),
    };
  }
}
