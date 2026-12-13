import { ACCOUNT_TOKEN_TTL_MS, AccountToken } from './account-token.js';

const now = new Date('2026-05-01T10:00:00.000Z');
const issue = (purpose: 'email_verification' | 'password_reset' = 'email_verification') =>
  AccountToken.issue({ id: 't1', userId: 'u1', purpose, tokenHash: 'h', now });

describe('AccountToken', () => {
  it('caduca según su propósito', () => {
    const reset = issue('password_reset').toSnapshot();
    expect(reset.expiresAt.getTime() - now.getTime()).toBe(ACCOUNT_TOKEN_TTL_MS.password_reset);
    expect(reset.usedAt).toBeNull();
  });

  it('se consume una sola vez', () => {
    const token = issue();
    expect(token.consume(now).ok).toBe(true);
    expect(token.usedAt).toEqual(now);

    const second = token.consume(now);
    expect(!second.ok && second.error.code).toBe('invalid_token');
  });

  it('no se puede consumir caducado', () => {
    const token = issue();
    const later = new Date(now.getTime() + ACCOUNT_TOKEN_TTL_MS.email_verification);
    expect(token.isUsable(later)).toBe(false);
    expect(token.consume(later).ok).toBe(false);
  });

  it('expone sus datos y se reconstruye desde un snapshot', () => {
    const token = AccountToken.restore(issue('password_reset').toSnapshot());
    expect([token.id, token.userId, token.purpose]).toEqual(['t1', 'u1', 'password_reset']);
  });
});
