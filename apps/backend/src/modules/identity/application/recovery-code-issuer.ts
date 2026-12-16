import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import { formatRecoveryCode, RECOVERY_CODE_COUNT } from '../domain/recovery-code.js';
import type { OpaqueTokenGenerator } from './ports/opaque-token-generator.js';
import type { RecoveryCodeGenerator } from './ports/recovery-code-generator.js';
import type { RecoveryCodeRepository } from './ports/recovery-code-repository.js';

/** Genera una tanda nueva de códigos (invalida la anterior) y la devuelve en claro una vez. */
export class RecoveryCodeIssuer {
  constructor(
    private readonly codes: RecoveryCodeRepository,
    private readonly generator: RecoveryCodeGenerator,
    private readonly hasher: OpaqueTokenGenerator,
    private readonly clock: Clock,
  ) {}

  async issue(userId: string): Promise<string[]> {
    const raw = this.generator.generate(RECOVERY_CODE_COUNT);
    await this.codes.replaceAll(
      userId,
      raw.map((code) => this.hasher.hash(code)),
      this.clock.now(),
    );
    return raw.map(formatRecoveryCode);
  }
}
