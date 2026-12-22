import { RecordingAdminAudit } from '../../../shared-kernel/testing/recording-admin-audit.js';
import type { UserRole } from '../domain/user.js';
import { TotpFactor } from '../domain/totp-factor.js';
import { FakeTotp } from '../testing/fake-totp.js';
import { identityFixture, type IdentityFixture } from '../testing/identity-fixture.js';
import { aUser } from '../testing/user.builder.js';
import { ChangeUserRole } from './change-user-role.use-case.js';
import { GrantRole } from './grant-role.use-case.js';

const ROOT = '00000000-0000-7000-8000-000000000001';
const ADA = '00000000-0000-7000-8000-000000000002';

describe('GrantRole', () => {
  let f: IdentityFixture;
  const totpCode = () => FakeTotp.codeAt(f.clock.now());
  let audit: RecordingAdminAudit;
  let grant: GrantRole;

  beforeEach(async () => {
    f = identityFixture();
    audit = new RecordingAdminAudit();
    grant = new GrantRole(
      f.users,
      f.totpFactors,
      f.twoFactorGuard,
      new ChangeUserRole(f.users, f.sessions, f.clock, audit),
    );
    await save(ROOT, 'root@example.com', 'superadmin');
    await save(ADA, 'ada@example.com', 'user');
  });

  const save = (id: string, email: string, role: UserRole, verified = true) => {
    const user = aUser().withId(id).withEmail(email).withRole(role);
    return f.users.save((verified ? user.verified(f.clock.now()) : user).build());
  };

  const command = (over: Partial<Parameters<GrantRole['execute']>[0]> = {}) => ({
    actorId: ROOT,
    email: 'ada@example.com',
    role: 'admin' as const,
    code: '000000',
    ip: null,
    ...over,
  });

  const code = async (over: Parameters<typeof command>[0] = {}) => {
    const result = await grant.execute(command(over));
    return result.ok ? 'ok' : result.error.code;
  };

  it('sin verificación en dos pasos activada no concede nada', async () => {
    expect(await code()).toBe('totp_not_enabled');
    expect(audit.entries).toEqual([]);
  });

  describe('con verificación en dos pasos', () => {
    beforeEach(async () => {
      await f.totpFactors.save(
        TotpFactor.restore({
          userId: ROOT,
          secretCiphertext: f.cipher.encrypt('SECRET1'),
          confirmedAt: f.clock.now(),
          lastUsedStep: null,
          createdAt: f.clock.now(),
        }),
      );
    });

    it('concede el rol, revoca sesiones y lo anota', async () => {
      expect(await code({ code: totpCode() })).toBe('ok');

      expect((await f.users.findById(ADA))?.role).toBe('admin');
      expect(audit.entries).toMatchObject([{ actorId: ROOT, targetUserId: ADA }]);
    });

    it('un código equivocado no cambia nada', async () => {
      expect(await code({ code: '999999' })).toBe('invalid_code');
      expect((await f.users.findById(ADA))?.role).toBe('user');
    });

    it('no toca al súper administrador', async () => {
      expect(await code({ code: totpCode(), email: 'root@example.com', role: 'user' })).toBe(
        'superadmin_protected',
      );
    });

    it('no da permisos a una cuenta sin email confirmado, pero sí se los quita', async () => {
      await save('00000000-0000-7000-8000-000000000003', 'eve@example.com', 'moderator', false);

      expect(await code({ code: totpCode(), email: 'eve@example.com' })).toBe(
        'account_not_eligible',
      );
      f.clock.advance(30_000);
      expect(await code({ code: totpCode(), email: 'eve@example.com', role: 'user' })).toBe('ok');
    });

    it('una cuenta que no existe da user_not_found', async () => {
      expect(await code({ code: totpCode(), email: 'nadie@example.com' })).toBe('user_not_found');
    });
  });
});
