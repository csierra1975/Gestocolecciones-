import {
  ACCOUNT_DISTRIBUTED_LOCKOUT,
  ACCOUNT_LOCKOUT,
  IP_LOCKOUT,
  lockoutDurationMs,
} from './login-lockout.js';

const MINUTE = 60_000;

describe('lockoutDurationMs', () => {
  it('no bloquea por debajo del umbral', () => {
    expect(lockoutDurationMs(4, ACCOUNT_LOCKOUT)).toBe(0);
  });

  it('dobla el bloqueo con cada fallo hasta el máximo', () => {
    expect([5, 6, 7, 8, 9, 10, 50].map((n) => lockoutDurationMs(n, ACCOUNT_LOCKOUT))).toEqual([
      MINUTE,
      2 * MINUTE,
      4 * MINUTE,
      8 * MINUTE,
      15 * MINUTE,
      15 * MINUTE,
      15 * MINUTE,
    ]);
  });

  it('por cuenta repartida entre IP tolera 20 fallos y bloquea hasta 15 minutos', () => {
    expect(lockoutDurationMs(19, ACCOUNT_DISTRIBUTED_LOCKOUT)).toBe(0);
    expect(lockoutDurationMs(20, ACCOUNT_DISTRIBUTED_LOCKOUT)).toBe(MINUTE);
    expect(lockoutDurationMs(1000, ACCOUNT_DISTRIBUTED_LOCKOUT)).toBe(15 * MINUTE);
  });

  it('por IP tolera más fallos y bloquea hasta una hora', () => {
    expect(lockoutDurationMs(19, IP_LOCKOUT)).toBe(0);
    expect(lockoutDurationMs(20, IP_LOCKOUT)).toBe(MINUTE);
    expect(lockoutDurationMs(1000, IP_LOCKOUT)).toBe(60 * MINUTE);
  });
});
