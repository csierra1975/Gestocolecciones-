import type { PasskeyRepository } from '../application/ports/passkey-repository.js';
import type { UserRepository } from '../application/ports/user-repository.js';
import { aPasskey } from './passkey.builder.js';
import { aUser } from './user.builder.js';

const ADA = '00000000-0000-7000-8000-0000000000aa';
const BEA = '00000000-0000-7000-8000-0000000000bb';
const now = new Date('2026-05-01T10:00:00.000Z');

/** Contrato del puerto PasskeyRepository (fake y Drizzle). */
export function passkeyRepositoryContract(
  name: string,
  make: () => Promise<{ passkeys: PasskeyRepository; users: UserRepository }>,
): void {
  describe(`PasskeyRepository contract: ${name}`, () => {
    let passkeys: PasskeyRepository;

    beforeEach(async () => {
      const repositories = await make();
      passkeys = repositories.passkeys;
      await repositories.users.save(aUser().withId(ADA).build());
      await repositories.users.save(aUser().withId(BEA).withEmail('bea@example.com').build());
    });

    it('guarda, lista por dueña en orden de alta y busca por credencial', async () => {
      const second = aPasskey()
        .withId('00000000-0000-7000-8000-000000000102')
        .ownedBy(ADA)
        .withCredentialId('c2')
        .createdAt(new Date('2026-02-01T00:00:00.000Z'))
        .build();
      const first = aPasskey()
        .withId('00000000-0000-7000-8000-000000000101')
        .ownedBy(ADA)
        .withCredentialId('c1')
        .build();
      expect(await passkeys.save(second)).toBe(true);
      expect(await passkeys.save(first)).toBe(true);

      expect((await passkeys.listByUser(ADA)).map((passkey) => passkey.credentialId)).toEqual([
        'c1',
        'c2',
      ]);
      expect(await passkeys.listByUser(BEA)).toEqual([]);
      expect((await passkeys.findByCredentialId('c2'))?.toSnapshot()).toEqual(second.toSnapshot());
      expect(await passkeys.findByCredentialId('nope')).toBeNull();
    });

    it('persiste el uso y rechaza una credencial repetida', async () => {
      const passkey = aPasskey().ownedBy(ADA).withCredentialId('c1').build();
      await passkeys.save(passkey);
      passkey.recordUse(7, false, now);

      expect(await passkeys.save(passkey)).toBe(true);
      expect((await passkeys.findByCredentialId('c1'))?.toSnapshot()).toMatchObject({
        counter: 7,
        backedUp: false,
        lastUsedAt: now,
      });

      const clone = aPasskey()
        .withId('00000000-0000-7000-8000-000000000109')
        .ownedBy(BEA)
        .withCredentialId('c1')
        .build();
      expect(await passkeys.save(clone)).toBe(false);
    });

    it('solo la dueña puede borrarla', async () => {
      const passkey = aPasskey().ownedBy(ADA).build();
      await passkeys.save(passkey);

      expect(await passkeys.delete(BEA, passkey.id)).toBe(false);
      expect(await passkeys.delete(ADA, passkey.id)).toBe(true);
      expect(await passkeys.delete(ADA, passkey.id)).toBe(false);
    });
  });
}
