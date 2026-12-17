import type { RefreshSessionRepository } from '../application/ports/refresh-session-repository.js';
import type { UserRepository } from '../application/ports/user-repository.js';
import { RefreshSession } from '../domain/refresh-session.js';
import { aUser } from './user.builder.js';

const ACCOUNT_A = '00000000-0000-7000-8000-0000000000a1';
const ACCOUNT_B = '00000000-0000-7000-8000-0000000000b1';
const now = new Date('2026-05-01T10:00:00.000Z');
const later = new Date('2026-05-01T11:00:00.000Z');
const client = { userAgent: 'Firefox', ip: '203.0.113.7' };

const sessionId = (n: number) => `00000000-0000-7000-8000-${String(n).padStart(12, '0')}`;
const start = (n: number, userId = ACCOUNT_A) =>
  RefreshSession.start({
    id: sessionId(n),
    userId,
    tokenHash: `hash-${n}`,
    ttlMs: 60_000_000,
    now,
    client,
  });

/** Contrato del puerto RefreshSessionRepository (fake y Drizzle). */
export function refreshSessionRepositoryContract(
  name: string,
  make: () => Promise<{ sessions: RefreshSessionRepository; users: UserRepository }>,
): void {
  describe(`RefreshSessionRepository contract: ${name}`, () => {
    let sessions: RefreshSessionRepository;

    beforeEach(async () => {
      const repositories = await make();
      sessions = repositories.sessions;
      await repositories.users.save(aUser().withId(ACCOUNT_A).withEmail('a@example.com').build());
      await repositories.users.save(aUser().withId(ACCOUNT_B).withEmail('b@example.com').build());
    });

    it('guarda una sesión y la encuentra por el hash del token', async () => {
      const session = start(1);
      await sessions.save(session);

      expect((await sessions.findByHash('hash-1'))?.toSnapshot()).toEqual(session.toSnapshot());
      expect(await sessions.findByHash('otro')).toBeNull();
    });

    it('persiste la rotación: el anterior revocado y el sucesor en la familia', async () => {
      const first = start(1);
      await sessions.save(first);
      const next = first.rotate({ id: sessionId(2), tokenHash: 'hash-2', ttlMs: 1, now, client });
      await sessions.save(first);
      await sessions.save(next);

      expect((await sessions.findByHash('hash-1'))?.wasRotated).toBe(true);
      expect((await sessions.findByHash('hash-2'))?.familyId).toBe(sessionId(1));
    });

    it('revoca un token solo si sigue vigente (revokeIfActive)', async () => {
      await sessions.save(start(1));

      expect(await sessions.revokeIfActive(sessionId(1), later, 'rotated')).toBe(true);
      expect(await sessions.revokeIfActive(sessionId(1), later, 'rotated')).toBe(false);
      expect(await sessions.revokeIfActive(sessionId(9), later, 'rotated')).toBe(false);
      expect((await sessions.findByHash('hash-1'))?.wasRotated).toBe(true);
    });

    it('revoca una familia entera sin tocar las demás', async () => {
      const first = start(1);
      const next = first.rotate({
        id: sessionId(2),
        tokenHash: 'hash-2',
        ttlMs: 60_000_000,
        now,
        client,
      });
      await sessions.save(first);
      await sessions.save(next);
      await sessions.save(start(3));

      await sessions.revokeFamily(sessionId(1), later, 'reuse_detected');

      expect((await sessions.findByHash('hash-1'))?.revokedReason).toBe('rotated');
      expect((await sessions.findByHash('hash-2'))?.revokedReason).toBe('reuse_detected');
      expect((await sessions.findByHash('hash-3'))?.isActive(later)).toBe(true);
    });

    it('revoca todas las sesiones de un usuario y solo las suyas', async () => {
      await sessions.save(start(1));
      await sessions.save(start(2));
      await sessions.save(start(3, ACCOUNT_B));

      await sessions.revokeAllForUser(ACCOUNT_A, later, 'password_changed');

      expect((await sessions.findByHash('hash-1'))?.revokedReason).toBe('password_changed');
      expect((await sessions.findByHash('hash-2'))?.revokedReason).toBe('password_changed');
      expect((await sessions.findByHash('hash-3'))?.isActive(later)).toBe(true);
    });
  });
}
