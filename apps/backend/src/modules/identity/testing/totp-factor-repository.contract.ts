import type { TotpFactorRepository } from '../application/ports/totp-factor-repository.js';
import type { UserRepository } from '../application/ports/user-repository.js';
import { TotpFactor } from '../domain/totp-factor.js';
import { aUser } from './user.builder.js';

const OWNER_ID = '00000000-0000-7000-8000-0000000000aa';
const now = new Date('2026-05-01T10:00:00.000Z');

/** Contrato del puerto TotpFactorRepository (fake y Drizzle). */
export function totpFactorRepositoryContract(
  name: string,
  make: () => Promise<{ factors: TotpFactorRepository; users: UserRepository }>,
): void {
  describe(`TotpFactorRepository contract: ${name}`, () => {
    let factors: TotpFactorRepository;

    beforeEach(async () => {
      const repositories = await make();
      factors = repositories.factors;
      await repositories.users.save(aUser().withId(OWNER_ID).build());
    });

    it('guarda, sustituye y borra el factor del usuario', async () => {
      expect(await factors.findByUser(OWNER_ID)).toBeNull();
      await factors.save(TotpFactor.enroll({ userId: OWNER_ID, secretCiphertext: 'a', now }));
      const second = TotpFactor.enroll({ userId: OWNER_ID, secretCiphertext: 'b', now });
      second.confirm(100, now);
      await factors.save(second);

      expect((await factors.findByUser(OWNER_ID))?.toSnapshot()).toEqual(second.toSnapshot());

      await factors.delete(OWNER_ID);
      expect(await factors.findByUser(OWNER_ID)).toBeNull();
    });

    it('registra cada paso una sola vez y nunca uno anterior', async () => {
      await factors.save(TotpFactor.enroll({ userId: OWNER_ID, secretCiphertext: 'a', now }));

      expect(await factors.recordUse(OWNER_ID, 100)).toBe(true);
      expect(await factors.recordUse(OWNER_ID, 100)).toBe(false);
      expect(await factors.recordUse(OWNER_ID, 99)).toBe(false);
      expect(await factors.recordUse(OWNER_ID, 101)).toBe(true);
      expect((await factors.findByUser(OWNER_ID))?.toSnapshot().lastUsedStep).toBe(101);
      expect(await factors.recordUse('00000000-0000-7000-8000-0000000000bb', 1)).toBe(false);
    });
  });
}
