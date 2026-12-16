import {
  collectionSchema,
  collectionValueHistorySchema,
  itemMarketValueSchema,
  itemSchema,
} from '@gestocolecciones/contracts';
import { PS2 } from '../src/modules/catalog/testing/platform.fixtures.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Auth = { authorization: string };

const userId = (n: number) => `00000000-0000-7000-8000-00000000000${String(n)}`;

describe('Valor de mercado (e2e)', () => {
  let t: TestApp;
  let people: Auth[];
  let adaCollection: string;
  let adaItem: string;

  const api = (method: 'GET' | 'POST', url: string, headers?: Auth, payload?: object) =>
    t.app.inject({
      method,
      url: `/api/v1${url}`,
      ...(headers ? { headers } : {}),
      ...(payload ? { payload } : {}),
    });

  /** Cada persona cataloga el mismo juego (misma ficha) con lo que pagó. */
  const buy = async (headers: Auth, amountMinor: number | null) => {
    const collection = collectionSchema.parse(
      (await api('POST', '/collections', headers, { typeId: 'videogames', name: 'Retro' })).json(),
    );
    const item = itemSchema.parse(
      (
        await api('POST', `/collections/${collection.id}/items`, headers, {
          kind: 'game',
          title: 'Shadow of the Colossus',
          metadata: { provider: 'igdb', externalId: '1001' },
          attributes: { platform: PS2.id, format: 'physical' },
          ...(amountMinor === null ? {} : { purchasePrice: { amountMinor, currency: 'EUR' } }),
        })
      ).json(),
    );
    return { collectionId: collection.id, itemId: item.id };
  };

  beforeEach(async () => {
    t = await createTestApp();
    people = [];
    for (let n = 1; n <= 5; n++) {
      people.push(await signInAs(t, { id: userId(n), email: `u${String(n)}@example.com` }));
    }
    const [ada, ...others] = people;
    if (!ada) throw new Error('setup');
    ({ collectionId: adaCollection, itemId: adaItem } = await buy(ada, 2000));
    for (const [i, headers] of others.entries()) await buy(headers, 3000 + i * 1000);
  });

  afterEach(async () => {
    await t.close();
  });

  const marketValue = (headers?: Auth) =>
    api('GET', `/collections/${adaCollection}/items/${adaItem}/market-value`, headers);

  it('exige sesión y solo la dueña ve el valor de lo suyo', async () => {
    expect((await marketValue()).statusCode).toBe(401);
    expect((await marketValue(people[1])).statusCode).toBe(404);
    expect(
      (await api('GET', `/collections/${adaCollection}/value-history`, people[1])).statusCode,
    ).toBe(404);
  });

  it('sin instantánea aún no hay estimación', async () => {
    const value = itemMarketValueSchema.parse((await marketValue(people[0])).json());
    expect(value).toEqual({ catalogued: true, currency: 'EUR', estimate: null, history: [] });
  });

  it('estima con lo pagado por cinco personas y da la evolución frente a lo pagado', async () => {
    expect(await t.takeMarketSnapshots()).toBe(2);

    const value = itemMarketValueSchema.parse((await marketValue(people[0])).json());
    // Mediana de 20, 30, 40, 50 y 60 €.
    expect(value.estimate).toMatchObject({
      valueMinor: 4000,
      currency: 'EUR',
      sampleSize: 5,
      sources: { community: 5, board: 0 },
      scope: 'platform',
    });
    expect(value.history).toHaveLength(1);

    const history = collectionValueHistorySchema.parse(
      (await api('GET', `/collections/${adaCollection}/value-history`, people[0])).json(),
    );
    expect(history).toMatchObject({ currency: 'EUR', heldItems: 1, cataloguedItems: 1 });
    expect(history.points).toEqual([
      expect.objectContaining({ valueMinor: 4000, paidMinor: 2000, valuedItems: 1 }),
    ]);
  });

  it('con menos de cinco personas lo pagado no cuenta', async () => {
    await t.close();
    t = await createTestApp();
    const few: Auth[] = [];
    for (let n = 1; n <= 4; n++) {
      few.push(await signInAs(t, { id: userId(n), email: `u${String(n)}@example.com` }));
    }
    for (const headers of few) await buy(headers, 2500);
    expect(await t.takeMarketSnapshots()).toBe(0);
  });
});
