import {
  formatRecoveryCode,
  isTotpCode,
  normalizeRecoveryCode,
  RECOVERY_CODE_ALPHABET,
} from './recovery-code.js';

describe('códigos de recuperación', () => {
  it('el alfabeto tiene 32 símbolos sin repetir y sin 0, O, 1 ni I', () => {
    expect(new Set(RECOVERY_CODE_ALPHABET).size).toBe(32);
    expect(RECOVERY_CODE_ALPHABET).not.toMatch(/[0O1I]/);
  });

  it('se muestran en grupos de cuatro y se aceptan como los escriba la persona', () => {
    expect(formatRecoveryCode('ABCDEFGHJKMN')).toBe('ABCD-EFGH-JKMN');
    expect(normalizeRecoveryCode(' abcd-efgh jkmn ')).toBe('ABCDEFGHJKMN');
  });

  it('seis dígitos son un código TOTP; lo demás, de recuperación', () => {
    expect(isTotpCode('123456')).toBe(true);
    expect(isTotpCode('123 456')).toBe(true);
    expect(isTotpCode('12345')).toBe(false);
    expect(isTotpCode('ABCD-EFGH-JKMN')).toBe(false);
  });
});
