import type { MarketSnapshotRepository } from '../application/ports/valuation-ports.js';
import type { MarketSnapshot } from '../domain/value-history.js';

/** Fichas del catálogo y plataforma que deben existir. */
export const CONTRACT_ENTRIES = [
  '01940000-0000-7000-8000-00000000e001',
  '01940000-0000-7000-8000-00000000e002',
] as const;
export const CONTRACT_PLATFORM = '01940000-0000-7000-8000-000000000202';

const W1 = new Date('2026-11-30T00:00:00.000Z');
const W2 = new Date('2026-12-07T00:00:00.000Z');

const snap = (overrides: Partial<MarketSnapshot>): MarketSnapshot => ({
  catalogEntryId: CONTRACT_ENTRIES[0],
  platformId: null,
  currency: 'EUR',
  valueMinor: 2500,
  sampleSize: 6,
  sources: { community: 5, board: 1 },
  takenAt: W1,
  ...overrides,
});

/** Contrato de MarketSnapshotRepository, para el fake y el adaptador de PostgreSQL. */
export function marketSnapshotRepositoryContract(
  name: string,
  setup: () => Promise<MarketSnapshotRepository>,
) {
  describe(`MarketSnapshotRepository (${name})`, () => {
    let repo: MarketSnapshotRepository;

    beforeEach(async () => {
      repo = await setup();
    });

    it('guarda las instantáneas de una semana y las lee por ficha, moneda y fecha', async () => {
      const first = snap({});
      const onPlatform = snap({ platformId: CONTRACT_PLATFORM, valueMinor: 3000 });
      const other = snap({ catalogEntryId: CONTRACT_ENTRIES[1] });
      const dollars = snap({ currency: 'USD' });
      await repo.replaceWeek(W1, [first, onPlatform, other, dollars]);
      await repo.replaceWeek(W2, [snap({ takenAt: W2, valueMinor: 2700 })]);

      const rows = await repo.history([CONTRACT_ENTRIES[0]], 'EUR', W1);
      expect(rows.map((r) => [r.takenAt.toISOString(), r.platformId, r.valueMinor])).toEqual([
        [W1.toISOString(), null, 2500],
        [W1.toISOString(), CONTRACT_PLATFORM, 3000],
        [W2.toISOString(), null, 2700],
      ]);
      expect(rows[0]).toEqual(
        expect.objectContaining({ sampleSize: 6, sources: { community: 5, board: 1 } }),
      );
      expect(await repo.history([CONTRACT_ENTRIES[0]], 'EUR', W2)).toHaveLength(1);
      expect(await repo.history([], 'EUR', W1)).toEqual([]);
    });

    it('rehacer una semana sustituye sus instantáneas y deja las demás', async () => {
      await repo.replaceWeek(W1, [snap({})]);
      await repo.replaceWeek(W2, [snap({ takenAt: W2 })]);
      await repo.replaceWeek(W2, [snap({ takenAt: W2, valueMinor: 9999 })]);
      const rows = await repo.history([CONTRACT_ENTRIES[0]], 'EUR', W1);
      expect(rows.map((r) => r.valueMinor)).toEqual([2500, 9999]);
    });
  });
}
