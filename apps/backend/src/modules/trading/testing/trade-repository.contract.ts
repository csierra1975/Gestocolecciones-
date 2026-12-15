import type { TradeRepository } from '../application/ports/trade-repository.js';
import { TradeReview } from '../domain/trade-review.js';
import { Trade, type TradeProps } from '../domain/trade.js';

export const CONTRACT_ADA = '00000000-0000-7000-8000-000000000001';
export const CONTRACT_BOB = '00000000-0000-7000-8000-000000000002';
export const CONTRACT_CAT = '00000000-0000-7000-8000-000000000003';
/** Ids de colecciones e ítems: el intercambio los guarda sin clave foránea, no hace falta que existan. */
export const CONTRACT_COLLECTIONS = {
  ada: '00000000-0000-7000-8000-00000000c001',
  bob: '00000000-0000-7000-8000-00000000c002',
} as const;
export const CONTRACT_ITEMS = {
  ada1: '00000000-0000-7000-8000-0000000a0001',
  ada2: '00000000-0000-7000-8000-0000000a0002',
  bob1: '00000000-0000-7000-8000-0000000b0001',
  bob2: '00000000-0000-7000-8000-0000000b0002',
} as const;

const T0 = new Date('2026-06-01T10:00:00.000Z');
let counter = 0;
const nextId = () => `00000000-0000-7000-8000-00000000f${String(++counter).padStart(3, '0')}`;

export const aTrade = (overrides: Partial<TradeProps> = {}): Trade =>
  Trade.restore({
    id: nextId(),
    proposerId: CONTRACT_ADA,
    receiverId: CONTRACT_BOB,
    offeredItemId: CONTRACT_ITEMS.ada1,
    requestedItemId: CONTRACT_ITEMS.bob1,
    offeredTitle: 'Chrono Trigger',
    requestedTitle: 'Earthbound',
    proposerCollectionId: CONTRACT_COLLECTIONS.ada,
    receiverCollectionId: null,
    message: null,
    status: 'proposed',
    proposerConfirmed: false,
    receiverConfirmed: false,
    version: 1,
    createdAt: T0,
    updatedAt: T0,
    ...overrides,
  });

/** Contrato de TradeRepository, para el fake y el adaptador de PostgreSQL. */
export function tradeRepositoryContract(name: string, setup: () => Promise<TradeRepository>) {
  describe(`TradeRepository (${name})`, () => {
    let repo: TradeRepository;

    beforeEach(async () => {
      repo = await setup();
    });

    it('guarda un intercambio y lo lee igual', async () => {
      const trade = aTrade({ message: 'Te cambio este' });
      await repo.insert(trade);
      expect((await repo.findById(trade.id))?.toProps()).toEqual(trade.toProps());
      expect(await repo.findById('00000000-0000-7000-8000-00000000ffff')).toBeNull();
    });

    it('actualiza con bloqueo optimista', async () => {
      const trade = aTrade();
      await repo.insert(trade);
      const later = new Date('2026-06-02T10:00:00.000Z');
      const accepted = trade.accept(CONTRACT_BOB, CONTRACT_COLLECTIONS.bob, later);
      if (!accepted.ok) throw new Error('setup');
      expect(await repo.update(accepted.value)).toBe(true);
      expect((await repo.findById(trade.id))?.toProps()).toEqual(accepted.value.toProps());
      // Otra transición construida sobre la versión antigua llega tarde.
      const stale = trade.reject(CONTRACT_BOB, later);
      if (!stale.ok) throw new Error('setup');
      expect(await repo.update(stale.value)).toBe(false);
      expect((await repo.findById(trade.id))?.status).toBe('accepted');
    });

    it('sabe si hay un intercambio abierto entre dos ítems', async () => {
      const { ada1, bob1, bob2 } = CONTRACT_ITEMS;
      const trade = aTrade({ offeredItemId: ada1, requestedItemId: bob1 });
      await repo.insert(trade);
      expect(await repo.hasOpenFor(ada1, bob1)).toBe(true);
      expect(await repo.hasOpenFor(ada1, bob2)).toBe(false);
      const rejected = trade.reject(CONTRACT_BOB, T0);
      if (!rejected.ok) throw new Error('setup');
      await repo.update(rejected.value);
      expect(await repo.hasOpenFor(ada1, bob1)).toBe(false);
    });

    it('pagina los intercambios de una persona, del más reciente al más antiguo', async () => {
      const day = (n: number) => new Date(`2026-06-0${n}T10:00:00.000Z`);
      const first = aTrade({ createdAt: day(1), updatedAt: day(1) });
      const second = aTrade({
        offeredItemId: CONTRACT_ITEMS.ada2,
        createdAt: day(2),
        updatedAt: day(2),
      });
      const third = aTrade({
        offeredItemId: CONTRACT_ITEMS.ada2,
        requestedItemId: CONTRACT_ITEMS.bob2,
        status: 'rejected',
        createdAt: day(3),
        updatedAt: day(3),
      });
      for (const t of [first, second, third]) await repo.insert(t);

      const page1 = await repo.page(CONTRACT_ADA, {}, 2);
      expect(page1.items.map((t) => t.id)).toEqual([third.id, second.id]);
      expect(page1.next).not.toBeNull();
      const page2 = await repo.page(CONTRACT_ADA, {}, 2, page1.next ?? undefined);
      expect(page2.items.map((t) => t.id)).toEqual([first.id]);
      expect(page2.next).toBeNull();

      const rejectedOnly = await repo.page(CONTRACT_BOB, { status: 'rejected' }, 10);
      expect(rejectedOnly.items.map((t) => t.id)).toEqual([third.id]);
      expect((await repo.page(CONTRACT_CAT, {}, 10)).items).toEqual([]);
    });

    describe('valoraciones y reputación', () => {
      const review = (tradeId: string, reviewerId: string, revieweeId: string, rating: number) => {
        const created = TradeReview.create({
          tradeId,
          reviewerId,
          revieweeId,
          rating,
          rawComment: 'Todo bien',
          now: T0,
        });
        if (!created.ok) throw new Error('setup');
        return created.value;
      };

      it('guarda una valoración por persona y por intercambio', async () => {
        const trade = aTrade({ status: 'completed', version: 4 });
        await repo.insert(trade);
        expect(await repo.insertReview(review(trade.id, CONTRACT_ADA, CONTRACT_BOB, 5))).toBe(true);
        expect(await repo.insertReview(review(trade.id, CONTRACT_ADA, CONTRACT_BOB, 1))).toBe(
          false,
        );
        expect(await repo.insertReview(review(trade.id, CONTRACT_BOB, CONTRACT_ADA, 4))).toBe(true);
        const [mine] = await repo.reviewsBy(CONTRACT_ADA, [trade.id]);
        expect(mine?.toProps()).toMatchObject({ rating: 5, comment: 'Todo bien' });
        expect(await repo.reviewsBy(CONTRACT_CAT, [trade.id])).toEqual([]);
        expect(await repo.reviewsBy(CONTRACT_ADA, [])).toEqual([]);
      });

      it('cuenta intercambios completados y valoraciones recibidas', async () => {
        const done = aTrade({ status: 'completed', version: 4 });
        const other = aTrade({
          offeredItemId: CONTRACT_ITEMS.ada2,
          requestedItemId: CONTRACT_ITEMS.bob2,
          status: 'completed',
          version: 4,
        });
        const open = aTrade({ offeredItemId: CONTRACT_ITEMS.ada2 });
        for (const t of [done, other, open]) await repo.insert(t);
        await repo.insertReview(review(done.id, CONTRACT_ADA, CONTRACT_BOB, 5));
        await repo.insertReview(review(other.id, CONTRACT_ADA, CONTRACT_BOB, 4));
        expect(await repo.reputationOf(CONTRACT_BOB)).toEqual({
          completedTrades: 2,
          reviewCount: 2,
          ratingSum: 9,
        });
        expect(await repo.reputationOf(CONTRACT_ADA)).toEqual({
          completedTrades: 2,
          reviewCount: 0,
          ratingSum: 0,
        });
        expect(await repo.reputationOf(CONTRACT_CAT)).toEqual({
          completedTrades: 0,
          reviewCount: 0,
          ratingSum: 0,
        });
      });
    });
  });
}
