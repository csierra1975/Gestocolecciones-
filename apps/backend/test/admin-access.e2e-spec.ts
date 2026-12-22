import {
  accessOverviewSchema,
  problemDetailsSchema,
  totpSetupResponseSchema,
} from '@gestocolecciones/contracts';
import { FakeTotp } from '../src/modules/identity/testing/fake-totp.js';
import { signInAs, TEST_PASSPHRASE } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Auth = { authorization: string };

describe('Permisos del súper administrador (e2e)', () => {
  let t: TestApp;
  let root: Auth;
  let ada: Auth;

  const api = (method: 'GET' | 'POST' | 'PUT', url: string, headers: Auth, payload?: object) =>
    t.app.inject({
      method,
      url: `/api/v1${url}`,
      headers,
      ...(payload ? { payload } : {}),
    });

  const grant = (role: 'user' | 'admin', code: string) =>
    api('PUT', '/admin/access/roles', root, { email: 'ada@example.com', role, code });

  beforeEach(async () => {
    t = await createTestApp();
    root = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000001',
      email: 'root@example.com',
      role: 'superadmin',
    });
    ada = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000002',
      email: 'ada@example.com',
    });
  });

  afterEach(() => t.app.close());

  const enableTwoFactor = async () => {
    const setup = await api('POST', '/me/two-factor/totp/setup', root, {
      password: TEST_PASSPHRASE,
    });
    totpSetupResponseSchema.parse(setup.json());
    const confirm = await api('POST', '/me/two-factor/totp/confirm', root, {
      code: FakeTotp.codeAt(t.clock.now()),
    });
    expect(confirm.statusCode).toBe(200);
    t.clock.advance(30_000);
  };

  it('sin verificación en dos pasos no se puede dar ningún rol', async () => {
    const res = await grant('admin', '123456');

    expect(res.statusCode).toBe(409);
    expect(problemDetailsSchema.parse(res.json()).code).toBe('totp_not_enabled');
  });

  it('da el rol con el código, el cambio surte efecto y queda en el diario', async () => {
    await enableTwoFactor();
    expect((await grant('admin', '000000')).statusCode).toBe(400);

    expect((await grant('admin', FakeTotp.codeAt(t.clock.now()))).statusCode).toBe(200);

    expect((await api('GET', '/admin/news/sources', ada)).statusCode).toBe(200);
    // Ni siquiera el delegado puede ver ni dar permisos.
    expect((await api('GET', '/admin/access', ada)).statusCode).toBe(403);
    const overview = accessOverviewSchema.parse((await api('GET', '/admin/access', root)).json());
    expect(overview.members).toEqual([
      { email: 'ada@example.com', role: 'admin' },
      { email: 'root@example.com', role: 'superadmin' },
    ]);
    expect(overview.history).toMatchObject([
      {
        action: 'role_changed',
        actorEmail: 'root@example.com',
        targetEmail: 'ada@example.com',
        detail: 'user -> admin',
      },
    ]);

    t.clock.advance(30_000);
    expect((await grant('user', FakeTotp.codeAt(t.clock.now()))).statusCode).toBe(200);
    expect((await api('GET', '/admin/news/sources', ada)).statusCode).toBe(403);
  });

  it('no admite dar el rol de súper administrador', async () => {
    const res = await api('PUT', '/admin/access/roles', root, {
      email: 'ada@example.com',
      role: 'superadmin',
      code: '123456',
    });

    expect(res.statusCode).toBe(400);
  });
});
