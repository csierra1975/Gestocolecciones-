import type { RecoveryCodeGenerator } from '../application/ports/recovery-code-generator.js';

/** Códigos predecibles de 12 símbolos: `AAAAAAAAAA02` es el segundo de la primera tanda. */
export class FakeRecoveryCodeGenerator implements RecoveryCodeGenerator {
  private batch = 0;

  generate(count: number): string[] {
    this.batch += 1;
    const prefix = String.fromCharCode(64 + this.batch).repeat(10);
    return Array.from(
      { length: count },
      (_, index) => `${prefix}${String(index + 1).padStart(2, '0')}`,
    );
  }
}
