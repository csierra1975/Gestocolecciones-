import { identityFixture } from '../testing/identity-fixture.js';
import { aUser } from '../testing/user.builder.js';
import { FindAccountContact } from './find-account-contact.use-case.js';

const ID = '00000000-0000-7000-8000-000000000001';

describe('FindAccountContact', () => {
  it('devuelve el email y el idioma de una cuenta con el email verificado', async () => {
    const f = identityFixture();
    await f.users.save(
      aUser().withId(ID).withEmail('ada@example.com').withLocale('en').verified().build(),
    );
    expect(await new FindAccountContact(f.users).execute({ userId: ID })).toEqual({
      email: 'ada@example.com',
      locale: 'en',
    });
  });

  it('no devuelve cuentas sin verificar ni inexistentes', async () => {
    const f = identityFixture();
    await f.users.save(aUser().withId(ID).build());
    const find = new FindAccountContact(f.users);
    expect(await find.execute({ userId: ID })).toBeNull();
    expect(await find.execute({ userId: '00000000-0000-7000-8000-0000000000ff' })).toBeNull();
  });
});
