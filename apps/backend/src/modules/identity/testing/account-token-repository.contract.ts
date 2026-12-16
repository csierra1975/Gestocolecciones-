import type { AccountTokenRepository } from '../application/ports/account-token-repository.js';
import type { UserRepository } from '../application/ports/user-repository.js';
import { AccountToken } from '../domain/account-token.js';
import { aUser } from './user.builder.js';

const OWNER_ID = '00000000-0000-7000-8000-0000000000aa';
const now = new Date('2026-05-01T10:00:00.000Z');

const token = (id: string, hash: string, purpose: 'email_verification' | 'password_reset') =>
  AccountToken.issue({ id, userId: OWNER_ID, purpose, tokenHash: hash, now });

/** Contrato del puerto AccountTokenRepository (fake y Drizzle). */
export function accountTokenRepositoryContract(
  name: string,
  make: () => Promise<{ tokens: AccountTokenRepository; users: UserRepository }>,
): void {
  describe(`AccountTokenRepository contract: ${name}`, () => {
    let tokens: AccountTokenRepository;

    beforeEach(async () => {
      const repositories = await make();
      tokens = repositories.tokens;
      await repositories.users.save(aUser().withId(OWNER_ID).build());
    });

    it('guarda un token y lo encuentra por propósito y hash', async () => {
      const saved = token('00000000-0000-7000-8000-000000000101', 'h1', 'email_verification');
      await tokens.save(saved);

      const found = await tokens.findByHash('email_verification', 'h1');

      expect(found?.toSnapshot()).toEqual(saved.toSnapshot());
      expect(await tokens.findByHash('password_reset', 'h1')).toBeNull();
      expect(await tokens.findByHash('email_verification', 'otro')).toBeNull();
    });

    it('persiste el consumo del token', async () => {
      const saved = token('00000000-0000-7000-8000-000000000102', 'h2', 'password_reset');
      await tokens.save(saved);
      saved.consume(now);

      await tokens.save(saved);

      expect((await tokens.findByHash('password_reset', 'h2'))?.usedAt).toEqual(now);
    });

    it('gasta un token una sola vez y nunca uno caducado (consume)', async () => {
      const id = '00000000-0000-7000-8000-000000000105';
      await tokens.save(token(id, 'h5', 'password_reset'));
      const expiredId = '00000000-0000-7000-8000-000000000106';
      await tokens.save(token(expiredId, 'h6', 'password_reset'));
      const muchLater = new Date(now.getTime() + 24 * 60 * 60 * 1000);

      expect(await tokens.consume(id, now)).toBe(true);
      expect(await tokens.consume(id, now)).toBe(false);
      expect(await tokens.consume(expiredId, muchLater)).toBe(false);
      expect((await tokens.findByHash('password_reset', 'h5'))?.usedAt).toEqual(now);
      expect((await tokens.findByHash('password_reset', 'h6'))?.usedAt).toBeNull();
    });

    it('invalida solo los tokens pendientes del usuario y propósito indicados', async () => {
      await tokens.save(token('00000000-0000-7000-8000-000000000103', 'a', 'email_verification'));
      await tokens.save(token('00000000-0000-7000-8000-000000000104', 'b', 'password_reset'));
      const later = new Date(now.getTime() + 1_000);

      await tokens.invalidateAll(OWNER_ID, 'email_verification', later);

      expect((await tokens.findByHash('email_verification', 'a'))?.usedAt).toEqual(later);
      expect((await tokens.findByHash('password_reset', 'b'))?.usedAt).toBeNull();
    });
  });
}
