import { collectionSchema, collectionStatsSchema } from '@gestocolecciones/contracts';
import { PS2 } from '../src/modules/catalog/testing/platform.fixtures.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

describe('Estadísticas de la colección (e2e)', () => {
  let t: TestApp;
  let ada: { authorization: string };

  beforeAll(async () => {
    t = await createTestApp();
    ada = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000001',
      email: 'ada@example.com',
    });
  });

  afterAll(async () => {
    await t.close();
  });

  it('resume la colección: recuentos, gasto por moneda, campos de dinero y altas por mes', async () => {
    const created = await t.app.inject({
      method: 'POST',
      url: '/api/v1/collections',
      headers: ada,
      payload: { typeId: 'videogames', name: 'Retro' },
    });
    const collectionUrl = `/api/v1/collections/${collectionSchema.parse(created.json()).id}`;
    const fields = await t.app.inject({
      method: 'PUT',
      url: `${collectionUrl}/custom-fields`,
      headers: { ...ada, 'if-match': 'W/"1"' },
      payload: { fields: [{ label: 'Tasación', dataType: 'money' }] },
    });
    const valueKey = collectionSchema.parse(fields.json()).customFields[0]?.key ?? '';
    const seeds = [
      {
        kind: 'game',
        title: 'Ico',
        attributes: { platform: PS2.id, format: 'physical' },
        purchasePrice: { amountMinor: 2000, currency: 'EUR' },
        customValues: { [valueKey]: { amountMinor: 9000, currency: 'EUR' } },
      },
      {
        kind: 'game',
        title: 'Okami',
        quantity: 2,
        status: 'sold',
        attributes: { platform: PS2.id, format: 'physical' },
        purchasePrice: { amountMinor: 1500, currency: 'USD' },
      },
    ];
    for (const seed of seeds) {
      const res = await t.app.inject({
        method: 'POST',
        url: `${collectionUrl}/items`,
        headers: ada,
        payload: seed,
      });
      expect(res.statusCode).toBe(201);
    }

    const res = await t.app.inject({ method: 'GET', url: `${collectionUrl}/stats`, headers: ada });

    expect(res.statusCode).toBe(200);
    const stats = collectionStatsSchema.parse(res.json());
    expect(stats.itemCount).toBe(2);
    expect(stats.unitCount).toBe(3);
    expect(stats.byPlatform).toEqual([{ key: PS2.id, count: 2 }]);
    expect(stats.byStatus.map((s) => s.key).sort()).toEqual(['owned', 'sold']);
    expect(stats.spent).toEqual([
      { currency: 'EUR', amountMinor: 2000, items: 1 },
      { currency: 'USD', amountMinor: 1500, items: 1 },
    ]);
    expect(stats.customMoney).toEqual([
      { key: valueKey, totals: [{ currency: 'EUR', amountMinor: 9000, items: 1 }] },
    ]);
    expect(stats.addedByMonth).toHaveLength(12);
    expect(stats.addedByMonth.at(-1)?.count).toBe(2);
    // Sin tipos de cambio descargados todavía, no hay conversión.
    expect(stats.converted).toBeNull();

    t.exchangeRateSource.publish({
      date: '2026-12-16',
      rates: [
        { currency: 'USD', rate: '1.0523' },
        { currency: 'JPY', rate: '162.45' },
      ],
    });
    await t.refreshExchangeRates();
    const converted = await t.app.inject({
      method: 'GET',
      url: `${collectionUrl}/stats`,
      headers: ada,
    });

    expect(collectionStatsSchema.parse(converted.json()).converted).toEqual({
      currency: 'EUR',
      ratesDate: '2026-12-16',
      source: 'ecb',
      rates: [{ currency: 'USD', rate: '0.95029934' }],
      // 20,00 € + 15,00 $ / 1,0523 = 20,00 € + 14,25 €
      spent: { amountMinor: 3425, items: 2, missingCurrencies: [] },
      customMoney: [
        { key: valueKey, total: { amountMinor: 9000, items: 1, missingCurrencies: [] } },
      ],
    });
  });

  it('una colección ajena responde 404', async () => {
    const bob = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000002',
      email: 'bob@example.com',
    });
    const created = await t.app.inject({
      method: 'POST',
      url: '/api/v1/collections',
      headers: bob,
      payload: { typeId: 'videogames', name: 'De Bob' },
    });
    const id = collectionSchema.parse(created.json()).id;

    const res = await t.app.inject({
      method: 'GET',
      url: `/api/v1/collections/${id}/stats`,
      headers: ada,
    });

    expect(res.statusCode).toBe(404);
  });
});
