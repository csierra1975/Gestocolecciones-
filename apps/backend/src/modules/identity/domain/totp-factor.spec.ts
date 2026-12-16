import { TotpFactor } from './totp-factor.js';

const now = new Date('2026-05-01T10:00:00.000Z');

describe('TotpFactor', () => {
  it('nace pendiente y se confirma con el primer paso válido', () => {
    const factor = TotpFactor.enroll({ userId: 'u1', secretCiphertext: 'c', now });
    expect(factor.isConfirmed).toBe(false);

    expect(factor.confirm(100, now)).toBe(true);

    expect(factor.isConfirmed).toBe(true);
    expect(factor.toSnapshot()).toMatchObject({ confirmedAt: now, lastUsedStep: 100 });
  });

  it('no acepta un paso ya usado ni uno anterior', () => {
    const factor = TotpFactor.enroll({ userId: 'u1', secretCiphertext: 'c', now });
    factor.confirm(100, now);

    expect(factor.acceptStep(100)).toBe(false);
    expect(factor.acceptStep(99)).toBe(false);
    expect(factor.acceptStep(101)).toBe(true);
  });
});
