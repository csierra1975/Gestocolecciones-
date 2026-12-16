import { randomInt } from 'node:crypto';
import type { RecoveryCodeGenerator } from '../application/ports/recovery-code-generator.js';
import { RECOVERY_CODE_ALPHABET, RECOVERY_CODE_LENGTH } from '../domain/recovery-code.js';

/** Códigos con `randomInt` (sin sesgo de módulo) sobre un alfabeto de 32 símbolos. */
export class CryptoRecoveryCodeGenerator implements RecoveryCodeGenerator {
  generate(count: number): string[] {
    return Array.from({ length: count }, () =>
      Array.from(
        { length: RECOVERY_CODE_LENGTH },
        () => RECOVERY_CODE_ALPHABET[randomInt(RECOVERY_CODE_ALPHABET.length)],
      ).join(''),
    );
  }
}
