import { RefreshSession } from './refresh-session.js';

const now = new Date('2026-05-01T10:00:00.000Z');
const client = { userAgent: 'Firefox', ip: '203.0.113.7' };
const start = () =>
  RefreshSession.start({ id: 's1', userId: 'u1', tokenHash: 'h1', ttlMs: 1_000, now, client });

describe('RefreshSession', () => {
  it('empieza una familia propia y activa hasta que caduca', () => {
    const session = start();
    expect(session.familyId).toBe('s1');
    expect(session.isActive(now)).toBe(true);
    expect(session.isActive(new Date(now.getTime() + 1_000))).toBe(false);
    expect(session.toSnapshot()).toMatchObject({ userAgent: 'Firefox', ip: '203.0.113.7' });
  });

  it('al rotar queda revocado y su sucesor hereda la familia', () => {
    const session = start();
    const later = new Date(now.getTime() + 500);

    const next = session.rotate({ id: 's2', tokenHash: 'h2', ttlMs: 1_000, now: later, client });

    expect(session.isActive(later)).toBe(false);
    expect(session.wasRotated).toBe(true);
    expect(next.familyId).toBe('s1');
    expect(next.userId).toBe('u1');
    expect(next.expiresAt).toEqual(new Date(later.getTime() + 1_000));
    expect(next.isActive(later)).toBe(true);
  });

  it('conserva el primer motivo de revocación', () => {
    const session = start();
    session.revoke(now, 'logout');
    session.revoke(now, 'reuse_detected');
    expect(session.revokedReason).toBe('logout');
    expect(session.wasRotated).toBe(false);
  });

  it('se reconstruye desde un snapshot', () => {
    const session = RefreshSession.restore(start().toSnapshot());
    expect(session.id).toBe('s1');
  });
});
