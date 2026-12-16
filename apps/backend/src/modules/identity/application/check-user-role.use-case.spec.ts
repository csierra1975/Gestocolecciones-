import { identityFixture, type IdentityFixture } from '../testing/identity-fixture.js';
import { aUser } from '../testing/user.builder.js';
import { CheckUserRole } from './check-user-role.use-case.js';

describe('CheckUserRole', () => {
  let f: IdentityFixture;
  let check: CheckUserRole;

  beforeEach(() => {
    f = identityFixture();
    check = new CheckUserRole(f.users);
  });

  it('acepta una cuenta activa con uno de los roles pedidos', async () => {
    const mod = aUser().withRole('moderator').build();
    await f.users.save(mod);
    expect(await check.execute({ userId: mod.id, roles: ['moderator', 'admin'] })).toBe(true);
  });

  it('rechaza si el rol guardado ya no es uno de los pedidos', async () => {
    const ada = aUser().withRole('user').build();
    await f.users.save(ada);
    expect(await check.execute({ userId: ada.id, roles: ['moderator', 'admin'] })).toBe(false);
  });

  it('rechaza una cuenta desactivada aunque tenga el rol', async () => {
    const mod = aUser().withRole('admin').withStatus('disabled').build();
    await f.users.save(mod);
    expect(await check.execute({ userId: mod.id, roles: ['admin'] })).toBe(false);
  });

  it('rechaza una cuenta que no existe', async () => {
    expect(
      await check.execute({ userId: '00000000-0000-7000-8000-000000000999', roles: ['admin'] }),
    ).toBe(false);
  });
});
