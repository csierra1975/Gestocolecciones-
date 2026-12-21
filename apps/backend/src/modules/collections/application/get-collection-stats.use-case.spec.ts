import { Money } from '../../../shared-kernel/domain/money.js';
import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { fillMonths } from '../domain/collection-stats.js';
import { aCollection } from '../testing/collection.builder.js';
import { InMemoryCollectionRepository } from '../testing/in-memory-collection-repository.js';
import { InMemoryCollectionStatsReader } from '../testing/in-memory-collection-stats-reader.js';
import { FakeCurrencyConverter } from '../testing/fake-currency-converter.js';
import { InMemoryItemRepository } from '../testing/in-memory-item-repository.js';
import { anItem } from '../testing/item.builder.js';
import { GetCollectionStats } from './get-collection-stats.use-case.js';

const ADA = '00000000-0000-7000-8000-000000000001';
const BOB = '00000000-0000-7000-8000-000000000002';
const COLLECTION = '00000000-0000-7000-8000-00000000c001';

describe('GetCollectionStats', () => {
  it('suma los campos propios de importe y da una serie de 12 meses con ceros', async () => {
    const collections = new InMemoryCollectionRepository();
    await collections.insert(
      aCollection()
        .withId(COLLECTION)
        .ownedBy(ADA)
        .withCustomFields([
          { key: 'cf_hours001', label: 'Horas', dataType: 'number', required: false, public: true },
          { key: 'cf_value001', label: 'Valor', dataType: 'money', required: false, public: false },
        ])
        .build(),
    );
    const items = new InMemoryItemRepository();
    await items.insert(
      anItem()
        .inCollection(COLLECTION)
        .ownedBy(ADA)
        .with({
          createdAt: new Date('2026-05-20T00:00:00Z'),
          customValues: { cf_value001: { amountMinor: 1200, currency: 'EUR' } },
        })
        .build(),
    );
    const clock = new FixedClock(new Date('2026-06-10T00:00:00Z'));
    const stats = new GetCollectionStats(
      collections,
      new InMemoryCollectionStatsReader(() => items.allProps()),
      new FakeCurrencyConverter(null),
      clock,
    );

    const result = await stats.execute({ userId: ADA, collectionId: COLLECTION });

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.customMoney).toEqual([
      { key: 'cf_value001', totals: [{ currency: 'EUR', amountMinor: 1200, items: 1 }] },
    ]);
    expect(result.value.addedByMonth).toHaveLength(12);
    expect(result.value.addedByMonth[0]).toEqual({ month: '2025-07', count: 0 });
    expect(result.value.addedByMonth.at(-2)).toEqual({ month: '2026-05', count: 1 });
    expect(result.value.addedByMonth.at(-1)).toEqual({ month: '2026-06', count: 0 });

    expect(result.value.converted).toBeNull();

    const foreign = await stats.execute({ userId: BOB, collectionId: COLLECTION });
    expect(!foreign.ok && foreign.error.code).toBe('collection_not_found');
  });

  it('pasa lo pagado y los campos de importe a la moneda de la colección', async () => {
    const collections = new InMemoryCollectionRepository();
    await collections.insert(
      aCollection()
        .withId(COLLECTION)
        .ownedBy(ADA)
        .withCustomFields([
          { key: 'cf_value001', label: 'Valor', dataType: 'money', required: false, public: false },
        ])
        .build(),
    );
    const items = new InMemoryItemRepository();
    let next = 0;
    const paid = (amountMinor: number, currency: string, value?: number) => {
      const price = Money.of(amountMinor, currency);
      if (!price.ok) throw new Error('importe de prueba inválido');
      next += 1;
      return anItem()
        .withId(`00000000-0000-7000-8000-0000000a000${String(next)}`)
        .inCollection(COLLECTION)
        .ownedBy(ADA)
        .with({
          purchasePrice: price.value,
          ...(value === undefined
            ? {}
            : { customValues: { cf_value001: { amountMinor: value, currency } } }),
        })
        .build();
    };
    await items.insert(paid(2000, 'EUR', 5000));
    await items.insert(paid(1000, 'USD', 3000));
    await items.insert(paid(1000, 'USD'));
    await items.insert(paid(700, 'ARS'));
    const stats = new GetCollectionStats(
      collections,
      new InMemoryCollectionStatsReader(() => items.allProps()),
      new FakeCurrencyConverter({ USD: 0.9 }),
      new FixedClock(new Date('2026-12-17T00:00:00Z')),
    );

    const result = await stats.execute({ userId: ADA, collectionId: COLLECTION });

    expect(result.ok && result.value.converted).toEqual({
      currency: 'EUR',
      ratesDate: '2026-12-16',
      source: 'ecb',
      rates: [{ currency: 'USD', rate: '0.9' }],
      spent: { amountMinor: 3800, items: 3, missingCurrencies: ['ARS'] },
      customMoney: [
        { key: 'cf_value001', total: { amountMinor: 7700, items: 2, missingCurrencies: [] } },
      ],
    });
  });

  it('la serie de meses cruza bien el cambio de año', () => {
    const months = fillMonths([], new Date('2026-01-31T23:59:59Z'), 3).map((m) => m.month);
    expect(months).toEqual(['2025-11', '2025-12', '2026-01']);
  });
});
