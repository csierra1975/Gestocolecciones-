import { identityFixture, type IdentityFixture } from '../testing/identity-fixture.js';
import { aUser } from '../testing/user.builder.js';
import { ChangeUserRole } from './change-user-role.use-case.js';

describe('ChangeUserRole', () => {
  let f: IdentityFixture;
  let change: ChangeUserRole;

  beforeEach(() => {
    f = identityFixture();
    change = new ChangeUserRole(f.users, f.clock);
  });

  it('asciende a moderador por email, sin distinguir mayúsculas', async () => {
    await f.users.save(aUser().withEmail('ada@example.com').build());
    f.clock.advance(1000);

    const result = await change.execute({ email: ' ADA@example.com ', role: 'moderator' });

    expect(result).toEqual({ ok: true, value: { previous: 'user', role: 'moderator' } });
    const [saved] = f.users.all();
    expect(saved?.role).toBe('moderator');
    expect(saved?.updatedAt).toEqual(f.clock.now());
  });

  it('repetirlo no cambia nada', async () => {
    await f.users.save(aUser().withRole('moderator').build());
    const before = f.users.all()[0]?.updatedAt;
    f.clock.advance(1000);

    const result = await change.execute({ email: 'ada@example.com', role: 'moderator' });

    expect(result.ok && result.value.previous).toBe('moderator');
    expect(f.users.all()[0]?.updatedAt).toEqual(before);
  });

  it('una cuenta que no existe da user_not_found', async () => {
    const result = await change.execute({ email: 'nadie@example.com', role: 'moderator' });
    expect(!result.ok && result.error.code).toBe('user_not_found');
  });

  it('un email no válido se rechaza', async () => {
    const result = await change.execute({ email: 'no', role: 'moderator' });
    expect(!result.ok && result.error.kind).toBe('validation');
  });
});
