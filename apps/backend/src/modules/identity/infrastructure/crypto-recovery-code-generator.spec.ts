import { RECOVERY_CODE_ALPHABET } from '../domain/recovery-code.js';
import { CryptoRecoveryCodeGenerator } from './crypto-recovery-code-generator.js';

describe('CryptoRecoveryCodeGenerator', () => {
  it('genera códigos distintos de 12 símbolos del alfabeto', () => {
    const codes = new CryptoRecoveryCodeGenerator().generate(10);

    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    for (const code of codes) {
      expect(code).toMatch(new RegExp(`^[${RECOVERY_CODE_ALPHABET}]{12}$`));
    }
  });
});
