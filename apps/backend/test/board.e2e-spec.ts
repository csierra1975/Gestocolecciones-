import { adPageSchema, adSchema, problemDetailsSchema } from '@gestocolecciones/contracts';
import { Profile } from '../src/modules/profiles/domain/profile.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Auth = { authorization: string };

const ADA_ID = '00000000-0000-7000-8000-000000000001';
const BOB_ID = '00000000-0000-7000-8000-000000000002';

describe('Tablón de anuncios (e2e)', () => {
  let t: TestApp;
  let ada: Auth;
  let bob: Auth;

  const api = (
    method: 'GET' | 'POST' | 'PUT' | 'DELETE',
    url: string,
    headers?: Auth,
    payload?: object,
  ) =>
    t.app.inject({
      method,
      url: `/api/v1${url}`,
      ...(headers ? { headers } : {}),
      ...(payload ? { payload } : {}),
    });

  const publish = (payload: object = {}, headers = ada) =>
    api('POST', '/me/ads', headers, { type: 'sell', title: 'Chrono Trigger', ...payload });

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, { id: ADA_ID, email: 'ada@example.com' });
    bob = await signInAs(t, { id: BOB_ID, email: 'bob@example.com' });
    for (const [headers, handle] of [
      [ada, 'ada_retro'],
      [bob, 'bob'],
    ] as const) {
      await api('PUT', '/me/profile', headers, {
        handle,
        displayName: null,
        bio: null,
        country: null,
      });
    }
    // Los perfiles de las pruebas son recientes: se envejecen para no chocar con los límites de cuentas nuevas.
    for (const id of [ADA_ID, BOB_ID]) {
      const found = (await t.profiles.findByUserIds([id]))[0];
      if (!found) throw new Error('falta el perfil');
      await t.profiles.save(
        Profile.restore({ ...found.toProps(), createdAt: new Date('2026-01-01T00:00:00.000Z') }),
      );
    }
  });

  afterEach(async () => {
    await t.close();
  });

  it('publicar exige sesión y perfil', async () => {
    expect((await api('POST', '/me/ads', undefined, { type: 'sell', title: 'X' })).statusCode).toBe(
      401,
    );
    const noProfile = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000009',
      email: 'z@example.com',
    });
    const res = await publish({}, noProfile);
    expect(res.statusCode).toBe(409);
    expect(problemDetailsSchema.parse(res.json()).code).toBe('profile_required');
  });

  it('publica un anuncio y el tablón público lo enseña sin sesión ni datos privados', async () => {
    const created = await publish({
      description: 'Con caja y manual',
      price: { amountMinor: 4500, currency: 'EUR' },
    });
    expect(created.statusCode).toBe(201);
    const ad = adSchema.parse(created.json());
    expect(ad).toMatchObject({
      type: 'sell',
      status: 'open',
      title: 'Chrono Trigger',
      price: { amountMinor: 4500, currency: 'EUR' },
      owner: { handle: 'ada_retro' },
      mine: true,
    });

    const board = await api('GET', '/board/ads');
    expect(board.statusCode).toBe(200);
    expect(adPageSchema.parse(board.json()).items.map((a) => a.id)).toEqual([ad.id]);
    expect(board.body).not.toContain(ADA_ID);
    expect(board.body).not.toContain('ada@example.com');
    expect((await api('GET', `/board/ads/${ad.id}`)).statusCode).toBe(200);
  });

  it('filtra por tipo y por texto', async () => {
    await publish({ title: 'Chrono Trigger' });
    await publish({ type: 'buy', title: 'Earthbound' });
    const buys = adPageSchema.parse((await api('GET', '/board/ads?type=buy')).json());
    expect(buys.items.map((a) => a.title)).toEqual(['Earthbound']);
    const text = adPageSchema.parse((await api('GET', '/board/ads?q=chrono')).json());
    expect(text.items.map((a) => a.title)).toEqual(['Chrono Trigger']);
    expect((await api('GET', '/board/ads?type=rent')).statusCode).toBe(400);
    expect((await api('GET', '/board/ads?cursor=basura')).statusCode).toBe(400);
  });

  it('rechaza enlaces, correos, precio en un cambio y campos de más', async () => {
    for (const payload of [
      { description: 'Mira https://tienda.es' },
      { description: 'Escríbeme a yo@correo.es' },
      { type: 'swap', price: { amountMinor: 100, currency: 'EUR' } },
      { title: '   ' },
      { catalogEntryId: '01940000-0000-7000-8000-00000000e999' },
      { extra: true },
    ]) {
      expect((await publish(payload)).statusCode, JSON.stringify(payload)).toBe(400);
    }
  });

  it('cerrar lo saca del tablón, sigue en mis anuncios y solo lo cierra su dueño', async () => {
    const ad = adSchema.parse((await publish()).json());
    expect((await api('POST', `/me/ads/${ad.id}/close`, bob)).statusCode).toBe(404);
    const closed = await api('POST', `/me/ads/${ad.id}/close`, ada);
    expect(adSchema.parse(closed.json()).status).toBe('closed');
    expect(adPageSchema.parse((await api('GET', '/board/ads')).json()).items).toEqual([]);
    expect((await api('GET', `/board/ads/${ad.id}`)).statusCode).toBe(404);
    const mine = adPageSchema.parse((await api('GET', '/me/ads', ada)).json());
    expect(mine.items.map((a) => [a.id, a.status])).toEqual([[ad.id, 'closed']]);
    expect(adPageSchema.parse((await api('GET', '/me/ads', bob)).json()).items).toEqual([]);
  });

  it('borrar es solo del dueño', async () => {
    const ad = adSchema.parse((await publish()).json());
    expect((await api('DELETE', `/me/ads/${ad.id}`, bob)).statusCode).toBe(404);
    expect((await api('DELETE', `/me/ads/${ad.id}`, ada)).statusCode).toBe(204);
    expect((await api('DELETE', `/me/ads/${ad.id}`, ada)).statusCode).toBe(404);
    expect((await api('GET', '/board/ads/no-es-uuid')).statusCode).toBe(404);
  });
});
