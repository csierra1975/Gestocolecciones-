import { Money } from '../../../shared-kernel/domain/money.js';
import type { CollectionStatsReader } from '../application/ports/collection-stats-reader.js';
import type { ItemRepository } from '../application/ports/item-repository.js';
import { CONTRACT_ADA, CONTRACT_BOB, CONTRACT_COLLECTIONS } from './item-repository.contract.js';
import { anItem, PS2_ID } from './item.builder.js';

const money = (amountMinor: number, currency: string): Money => {
  const result = Money.of(amountMinor, currency);
  if (!result.ok) throw new Error('importe de prueba no válido');
  return result.value;
};

const itemId = (n: number) => `00000000-0000-7000-8000-0000000b000${String(n)}`;

/**
 * Contrato del lado de lectura de estadísticas, para el fake y PostgreSQL. Necesita que
 * existan las colecciones de CONTRACT_COLLECTIONS (la primera de ADA y la segunda de BOB).
 */
export function collectionStatsReaderContract(
  name: string,
  setup: () => Promise<{ repo: ItemRepository; reader: CollectionStatsReader }>,
) {
  describe(`CollectionStatsReader (${name})`, () => {
    const [adaCollection, bobCollection] = CONTRACT_COLLECTIONS;
    const query = {
      collectionId: adaCollection,
      ownerId: CONTRACT_ADA,
      moneyFieldKeys: ['cf_value001'],
      addedSince: new Date('2026-02-01T00:00:00.000Z'),
    };

    it('cuenta, suma por moneda sin mezclarlas y agrupa las altas por mes', async () => {
      const { repo, reader } = await setup();
      const seeds = [
        anItem()
          .withId(itemId(1))
          .with({
            createdAt: new Date('2026-01-15T10:00:00Z'),
            quantity: 2,
            platformId: PS2_ID,
            purchasePrice: money(2000, 'EUR'),
            condition: { grade: 'good' },
            customValues: { cf_value001: { amountMinor: 5000, currency: 'EUR' } },
          }),
        anItem()
          .withId(itemId(2))
          .with({
            createdAt: new Date('2026-02-03T10:00:00Z'),
            status: 'sold',
            platformId: null,
            condition: null,
            purchasePrice: money(1500, 'EUR'),
            customValues: { cf_value001: { amountMinor: 700, currency: 'USD' } },
          }),
        anItem()
          .withId(itemId(3))
          .with({
            createdAt: new Date('2026-03-31T23:30:00Z'),
            kind: 'hardware',
            platformId: null,
            condition: null,
            purchasePrice: money(9000, 'JPY'),
            customValues: { cf_other01: { amountMinor: 1, currency: 'EUR' } },
          }),
      ];
      for (const seed of seeds) {
        await repo.insert(seed.inCollection(adaCollection).ownedBy(CONTRACT_ADA).build());
      }
      await repo.insert(
        anItem()
          .withId(itemId(9))
          .inCollection(bobCollection)
          .ownedBy(CONTRACT_BOB)
          .with({ purchasePrice: money(99999, 'EUR') })
          .build(),
      );

      const stats = await reader.aggregates(query);

      expect(stats.itemCount).toBe(3);
      expect(stats.unitCount).toBe(4);
      expect(stats.byStatus).toEqual([
        { key: 'owned', count: 2 },
        { key: 'sold', count: 1 },
      ]);
      expect(stats.byKind).toEqual([
        { key: 'game', count: 2 },
        { key: 'hardware', count: 1 },
      ]);
      expect(stats.byPlatform).toEqual([
        { key: null, count: 2 },
        { key: PS2_ID, count: 1 },
      ]);
      expect(stats.byGrade).toEqual([
        { key: null, count: 2 },
        { key: 'good', count: 1 },
      ]);
      expect(stats.spent).toEqual([
        { currency: 'EUR', amountMinor: 3500, items: 2 },
        { currency: 'JPY', amountMinor: 9000, items: 1 },
      ]);
      expect(stats.customMoney).toEqual({
        cf_value001: [
          { currency: 'EUR', amountMinor: 5000, items: 1 },
          { currency: 'USD', amountMinor: 700, items: 1 },
        ],
      });
      expect(
        [...stats.addedByMonth].sort((a, b) => (a.key ?? '').localeCompare(b.key ?? '')),
      ).toEqual([
        { key: '2026-02', count: 1 },
        { key: '2026-03', count: 1 },
      ]);
    });

    it('una colección vacía da ceros y listas vacías', async () => {
      const { reader } = await setup();
      expect(await reader.aggregates(query)).toEqual({
        itemCount: 0,
        unitCount: 0,
        byStatus: [],
        byKind: [],
        byPlatform: [],
        byGrade: [],
        spent: [],
        customMoney: { cf_value001: [] },
        addedByMonth: [],
      });
    });
  });
}
