import { barcodeMappingSchema } from '@gestocolecciones/contracts';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Auth = { authorization: string };

const CODE = '4006381333931';

describe('Índice de códigos de barras (e2e)', () => {
  let t: TestApp;
  let ada: Auth;

  const api = (method: 'GET' | 'PUT', url: string, headers?: Auth, payload?: object) =>
    t.app.inject({
      method,
      url: `/api/v1${url}`,
      ...(headers ? { headers } : {}),
      ...(payload ? { payload } : {}),
    });

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000001',
      email: 'ada@example.com',
    });
  });

  afterEach(async () => {
    await t.close();
  });

  it('exige sesión', async () => {
    expect((await api('GET', `/barcodes/${CODE}`)).statusCode).toBe(401);
    expect((await api('PUT', `/barcodes/${CODE}`)).statusCode).toBe(401);
  });

  it('un código desconocido es 404 y uno con dígito de control erróneo es 400', async () => {
    expect((await api('GET', `/barcodes/${CODE}`, ada)).statusCode).toBe(404);
    expect((await api('GET', '/barcodes/4006381333932', ada)).statusCode).toBe(400);
    expect((await api('GET', '/barcodes/abc', ada)).statusCode).toBe(400);
  });

  it('se confirma un código y a partir de entonces se resuelve', async () => {
    const put = await api('PUT', `/barcodes/${CODE}`, ada, {
      provider: 'igdb',
      externalId: '1001',
      title: 'Shadow of the Colossus',
    });
    expect(put.statusCode).toBe(200);
    const found = barcodeMappingSchema.parse((await api('GET', `/barcodes/${CODE}`, ada)).json());
    expect(found).toMatchObject({ provider: 'igdb', externalId: '1001', platformId: null });
  });

  it('otra persona no puede reescribir un código ya identificado', async () => {
    const bob = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000002',
      email: 'bob@example.com',
    });
    const first = { provider: 'igdb', externalId: '1001', title: 'Shadow of the Colossus' };
    expect((await api('PUT', `/barcodes/${CODE}`, ada, first)).statusCode).toBe(200);

    const hijack = await api('PUT', `/barcodes/${CODE}`, bob, { ...first, externalId: '6666' });
    expect(hijack.statusCode).toBe(409);
    expect(hijack.json()).toMatchObject({ code: 'barcode_already_mapped' });
    expect((await api('PUT', `/barcodes/${CODE}`, bob, first)).statusCode).toBe(200);

    const found = barcodeMappingSchema.parse((await api('GET', `/barcodes/${CODE}`, ada)).json());
    expect(found.externalId).toBe('1001');
  });

  it('rechaza cuerpos mal formados y campos de más', async () => {
    const ok = { provider: 'igdb', externalId: '1001', title: 'Ico' };
    expect((await api('PUT', `/barcodes/${CODE}`, ada, { ...ok, title: ' ' })).statusCode).toBe(
      400,
    );
    expect(
      (await api('PUT', `/barcodes/${CODE}`, ada, { ...ok, provider: 'a b' })).statusCode,
    ).toBe(400);
    expect((await api('PUT', `/barcodes/${CODE}`, ada, { ...ok, extra: 1 })).statusCode).toBe(400);
    expect((await api('PUT', '/barcodes/4006381333932', ada, ok)).statusCode).toBe(400);
  });
});
