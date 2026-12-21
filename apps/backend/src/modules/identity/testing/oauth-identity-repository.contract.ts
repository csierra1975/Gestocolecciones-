import type { OAuthIdentityRepository } from '../application/ports/oauth-identity-repository.js';
import type { UserRepository } from '../application/ports/user-repository.js';
import { OAuthIdentity } from '../domain/oauth-identity.js';
import { aUser } from './user.builder.js';

const ADA = '00000000-0000-7000-8000-0000000000aa';
const BEA = '00000000-0000-7000-8000-0000000000bb';
const now = new Date('2026-05-01T10:00:00.000Z');

const googleOf = (userId: string, subject: string) =>
  OAuthIdentity.link({
    userId,
    provider: 'google',
    subject,
    email: 'ada@gmail.com',
    createdAt: now,
  });

/** Contrato del puerto OAuthIdentityRepository (fake y Drizzle). */
export function oauthIdentityRepositoryContract(
  name: string,
  make: () => Promise<{ identities: OAuthIdentityRepository; users: UserRepository }>,
): void {
  describe(`OAuthIdentityRepository contract: ${name}`, () => {
    let identities: OAuthIdentityRepository;

    beforeEach(async () => {
      const repositories = await make();
      identities = repositories.identities;
      await repositories.users.save(aUser().withId(ADA).build());
      await repositories.users.save(aUser().withId(BEA).withEmail('bea@example.com').build());
    });

    it('vincula, busca por subject y lista por cuenta', async () => {
      expect(await identities.add(googleOf(ADA, 'sub-ada'))).toBe(true);

      const found = await identities.findBySubject('google', 'sub-ada');
      expect(found?.toSnapshot()).toEqual(googleOf(ADA, 'sub-ada').toSnapshot());
      expect(await identities.findBySubject('google', 'otro')).toBeNull();
      expect((await identities.listByUser(ADA)).map((identity) => identity.subject)).toEqual([
        'sub-ada',
      ]);
      expect(await identities.listByUser(BEA)).toEqual([]);
    });

    it('no admite el mismo subject en dos cuentas ni dos veces el proveedor en una', async () => {
      await identities.add(googleOf(ADA, 'sub-ada'));

      expect(await identities.add(googleOf(BEA, 'sub-ada'))).toBe(false);
      expect(await identities.add(googleOf(ADA, 'sub-otro'))).toBe(false);
      expect(await identities.listByUser(BEA)).toEqual([]);
    });

    it('desvincula solo de la cuenta indicada', async () => {
      await identities.add(googleOf(ADA, 'sub-ada'));

      expect(await identities.remove(BEA, 'google')).toBe(false);
      expect(await identities.remove(ADA, 'google')).toBe(true);
      expect(await identities.remove(ADA, 'google')).toBe(false);
      expect(await identities.findBySubject('google', 'sub-ada')).toBeNull();
    });
  });
}
