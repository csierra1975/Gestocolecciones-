import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import {
  isTotpCode,
  normalizeRecoveryCode,
  RECOVERY_CODE_LENGTH,
} from '../domain/recovery-code.js';
import type { OpaqueTokenGenerator } from './ports/opaque-token-generator.js';
import type { RecoveryCodeRepository } from './ports/recovery-code-repository.js';
import type { SecretCipher } from './ports/secret-cipher.js';
import type { Totp } from './ports/totp.js';
import type { TotpFactorRepository } from './ports/totp-factor-repository.js';

export type SecondFactorKind = 'totp' | 'recovery_code';

export const invalidCodeError = (): ValidationError =>
  new ValidationError([{ path: 'code', code: 'invalid_code' }], 'invalid_code');

/**
 * Comprueba un código del segundo factor: seis dígitos se tratan como TOTP y lo demás como
 * código de recuperación, que se gasta al usarlo. Un TOTP ya usado no vale dos veces.
 */
export class SecondFactorVerifier {
  constructor(
    private readonly factors: TotpFactorRepository,
    private readonly recoveryCodes: RecoveryCodeRepository,
    private readonly totp: Totp,
    private readonly cipher: SecretCipher,
    private readonly hasher: OpaqueTokenGenerator,
    private readonly clock: Clock,
  ) {}

  async verify(userId: string, input: string): Promise<SecondFactorKind | null> {
    const factor = await this.factors.findByUser(userId);
    if (!factor?.isConfirmed) {
      return null;
    }
    const now = this.clock.now();
    if (isTotpCode(input)) {
      const secret = this.cipher.decrypt(factor.secretCiphertext);
      const step = this.totp.matchingStep(secret, input.replace(/\s/g, ''), now);
      return step !== null && (await this.factors.recordUse(userId, step)) ? 'totp' : null;
    }
    const code = normalizeRecoveryCode(input);
    if (code.length !== RECOVERY_CODE_LENGTH) {
      return null;
    }
    const consumed = await this.recoveryCodes.consume(userId, this.hasher.hash(code), now);
    return consumed ? 'recovery_code' : null;
  }
}
