import {
  collectionSchema,
  itemSchema,
  loanListSchema,
  loanSchema,
  notificationPageSchema,
  problemDetailsSchema,
} from '@gestocolecciones/contracts';
import { PS2 } from '../src/modules/catalog/testing/platform.fixtures.js';
import { Loan } from '../src/modules/loans/domain/loan.js';
import { Profile } from '../src/modules/profiles/domain/profile.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Auth = { authorization: string };

const ADA_ID = '00000000-0000-7000-8000-000000000001';
const BOB_ID = '00000000-0000-7000-8000-000000000002';
const DAY_MS = 86_400_000;
/** Hace un par de días: el reloj de la app es el real, así que se envejece el préstamo. */
const PAST_DAY = new Date(Date.now() - 2 * DAY_MS).toISOString().slice(0, 10);

describe('Préstamos (e2e)', () => {
  let t: TestApp;
  let ada: Auth;
  let bob: Auth;
  let itemId: string;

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

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, { id: ADA_ID, email: 'ada@example.com' });
    bob = await signInAs(t, { id: BOB_ID, email: 'bob@example.com' });
    await api('PUT', '/me/profile', ada, {
      handle: 'ada_retro',
      displayName: null,
      bio: null,
      country: null,
    });
    const found = (await t.profiles.findByUserIds([ADA_ID]))[0];
    if (!found) throw new Error('falta el perfil');
    await t.profiles.save(
      Profile.restore({ ...found.toProps(), createdAt: new Date('2026-01-01T00:00:00.000Z') }),
    );
    const collection = collectionSchema.parse(
      (await api('POST', '/collections', ada, { typeId: 'videogames', name: 'Retro' })).json(),
    );
    itemId = itemSchema.parse(
      (
        await api('POST', `/collections/${collection.id}/items`, ada, {
          kind: 'game',
          title: 'Ico',
          attributes: { platform: PS2.id, format: 'physical' },
        })
      ).json(),
    ).id;
    // Los logros de catalogar avisan: se empieza sin esos avisos.
    await t.settleNotifications();
  });

  afterEach(async () => {
    await t.close();
  });

  const lend = (payload: object = {}, headers = ada) =>
    api('POST', '/me/loans', headers, { itemId, borrower: 'Marta', ...payload });
  const loans = async (status = 'active', headers = ada) =>
    loanListSchema.parse((await api('GET', `/me/loans?status=${status}`, headers)).json()).items;
  const tomorrow = () => new Date(Date.now() + DAY_MS).toISOString().slice(0, 10);
  /** Pone el día previsto de devolución en el pasado, como si hubieran pasado los días. */
  const expire = async (loanId: string) => {
    const loan = await t.loans.findOwned(loanId, ADA_ID);
    if (!loan) throw new Error('falta el préstamo');
    await t.loans.save(Loan.restore({ ...loan.toProps(), dueDate: PAST_DAY }));
  };

  it('exige sesión', async () => {
    expect((await api('GET', '/me/loans')).statusCode).toBe(401);
    expect((await api('POST', '/me/loans')).statusCode).toBe(401);
    expect(
      (await api('POST', '/me/loans/00000000-0000-7000-8000-0000000000aa/return')).statusCode,
    ).toBe(401);
  });

  it('presta, lista y devuelve; el historial guarda lo devuelto', async () => {
    const created = loanSchema.parse((await lend({ note: 'con caja' })).json());
    expect(created).toMatchObject({
      itemId,
      itemTitle: 'Ico',
      borrower: 'Marta',
      note: 'con caja',
      returnedAt: null,
      overdue: false,
    });
    expect(await loans()).toHaveLength(1);
    const returned = loanSchema.parse(
      (await api('POST', `/me/loans/${created.id}/return`, ada)).json(),
    );
    expect(returned.returnedAt).not.toBeNull();
    expect(await loans()).toEqual([]);
    expect(await loans('returned')).toHaveLength(1);
    expect((await lend()).statusCode).toBe(201);
  });

  it('por defecto lista los activos, y rechaza un estado desconocido', async () => {
    await lend();
    expect(loanListSchema.parse((await api('GET', '/me/loans', ada)).json()).items).toHaveLength(1);
    expect((await api('GET', '/me/loans?status=otro', ada)).statusCode).toBe(400);
  });

  it('no presta ítems ajenos ni inexistentes, ni dos veces el mismo', async () => {
    expect((await lend({}, bob)).statusCode).toBe(404);
    expect((await lend({ itemId: '00000000-0000-7000-8000-0000000000aa' })).statusCode).toBe(404);
    expect((await lend()).statusCode).toBe(201);
    const again = await lend({ borrower: 'Luis' });
    expect(again.statusCode).toBe(409);
    expect(problemDetailsSchema.parse(again.json()).status).toBe(409);
  });

  it('valida el nombre, los enlaces, la fecha y los campos de más', async () => {
    expect((await lend({ borrower: ' ' })).statusCode).toBe(400);
    expect((await lend({ borrower: 'http://x.es' })).statusCode).toBe(400);
    expect((await lend({ dueDate: '2020-01-01' })).statusCode).toBe(400);
    expect((await lend({ dueDate: 'mañana' })).statusCode).toBe(400);
    expect((await lend({ extra: 1 })).statusCode).toBe(400);
  });

  it('lo devuelto no se devuelve otra vez, y los préstamos ajenos no se tocan', async () => {
    const created = loanSchema.parse((await lend()).json());
    expect((await api('POST', `/me/loans/${created.id}/return`, bob)).statusCode).toBe(404);
    expect((await api('POST', `/me/loans/${created.id}/return`, ada)).statusCode).toBe(200);
    expect((await api('POST', `/me/loans/${created.id}/return`, ada)).statusCode).toBe(409);
    expect((await api('POST', '/me/loans/no-uuid/return', ada)).statusCode).toBe(404);
    expect(await loans('active', bob)).toEqual([]);
  });

  it('avisa una vez cuando vence un préstamo sin devolver', async () => {
    const created = loanSchema.parse((await lend({ dueDate: tomorrow() })).json());
    expect(await t.remindLoans()).toBe(0);
    await expire(created.id);
    expect((await loans())[0]?.overdue).toBe(true);
    expect(await t.remindLoans()).toBe(1);
    await t.drainOutbox();
    const page = notificationPageSchema.parse((await api('GET', '/me/notifications', ada)).json());
    expect(page.items).toHaveLength(1);
    expect(page.items[0]).toMatchObject({
      type: 'loan_overdue',
      itemId,
      adTitle: 'Ico',
      actor: { handle: 'ada_retro' },
    });
    expect(await t.remindLoans()).toBe(0);
    expect(t.notificationMails.sent).toEqual([]);
  });

  it('no avisa de lo que ya se devolvió', async () => {
    const created = loanSchema.parse((await lend({ dueDate: tomorrow() })).json());
    await api('POST', `/me/loans/${created.id}/return`, ada);
    await expire(created.id);
    expect(await t.remindLoans()).toBe(0);
  });
});
