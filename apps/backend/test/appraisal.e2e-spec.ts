import { collectionSchema, itemSchema } from '@gestocolecciones/contracts';
import { PS2 } from '../src/modules/catalog/testing/platform.fixtures.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Auth = { authorization: string };

const ADA_ID = '00000000-0000-7000-8000-000000000001';
const BOB_ID = '00000000-0000-7000-8000-000000000002';

describe('Informe en PDF de una colección (e2e)', () => {
  let t: TestApp;
  let ada: Auth;
  let bob: Auth;
  let collectionId: string;

  const api = (method: 'GET' | 'POST', url: string, headers?: Auth, payload?: object) =>
    t.app.inject({
      method,
      url: `/api/v1${url}`,
      ...(headers ? { headers } : {}),
      ...(payload ? { payload } : {}),
    });
  const addItem = async (title: string, extra: object = {}) =>
    itemSchema.parse(
      (
        await api('POST', `/collections/${collectionId}/items`, ada, {
          kind: 'game',
          title,
          attributes: { platform: PS2.id, format: 'physical' },
          ...extra,
        })
      ).json(),
    );

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, { id: ADA_ID, email: 'ada@example.com' });
    bob = await signInAs(t, { id: BOB_ID, email: 'bob@example.com' });
    collectionId = collectionSchema.parse(
      (await api('POST', '/collections', ada, { typeId: 'videogames', name: 'Retro' })).json(),
    ).id;
  });

  afterEach(async () => {
    await t.close();
  });

  it('exige sesión', async () => {
    expect((await api('GET', `/collections/${collectionId}/appraisal`)).statusCode).toBe(401);
  });

  it('descarga un PDF con cabeceras de adjunto privado', async () => {
    await addItem('Ico', { purchasePrice: { amountMinor: 3000, currency: 'EUR' } });
    await addItem('Wishlist game', { status: 'wishlist' });
    const res = await api('GET', `/collections/${collectionId}/appraisal`, ada);
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(String(res.headers['content-disposition'])).toMatch(
      /^attachment; filename="informe-\d{4}-\d{2}-\d{2}\.pdf"$/,
    );
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
  });

  it('también sale en inglés, y rechaza un idioma desconocido', async () => {
    expect(
      (await api('GET', `/collections/${collectionId}/appraisal?lang=en`, ada)).statusCode,
    ).toBe(200);
    expect(
      (await api('GET', `/collections/${collectionId}/appraisal?lang=fr`, ada)).statusCode,
    ).toBe(400);
  });

  it('la colección de otra persona no existe', async () => {
    expect((await api('GET', `/collections/${collectionId}/appraisal`, bob)).statusCode).toBe(404);
    expect(
      (await api('GET', '/collections/00000000-0000-7000-8000-0000000000aa/appraisal', ada))
        .statusCode,
    ).toBe(404);
    expect((await api('GET', '/collections/no-uuid/appraisal', ada)).statusCode).toBe(404);
  });
});
