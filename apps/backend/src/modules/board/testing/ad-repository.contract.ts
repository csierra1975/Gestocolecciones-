import type { AdRepository } from '../application/ports/ad-repository.js';
import { Ad } from '../domain/ad.js';

export const CONTRACT_ADA = '00000000-0000-7000-8000-000000000001';
export const CONTRACT_BOB = '00000000-0000-7000-8000-000000000002';
/** Ficha del catálogo que debe existir. */
export const CONTRACT_ENTRY = '01940000-0000-7000-8000-00000000e001';

const T0 = new Date('2026-06-01T10:00:00.000Z');
let counter = 0;

export const anAd = (
  overrides: {
    ownerId?: string;
    type?: string;
    title?: string;
    price?: { amountMinor: number; currency: string };
    catalogEntryId?: string;
    now?: Date;
  } = {},
): Ad => {
  const created = Ad.create({
    id: `00000000-0000-7000-8000-00000000d${String(++counter).padStart(3, '0')}`,
    ownerId: overrides.ownerId ?? CONTRACT_ADA,
    type: overrides.type ?? 'sell',
    title: overrides.title ?? 'Chrono Trigger',
    now: overrides.now ?? T0,
    ...(overrides.price ? { price: overrides.price } : {}),
    ...(overrides.catalogEntryId ? { catalogEntryId: overrides.catalogEntryId } : {}),
  });
  if (!created.ok) throw new Error('setup');
  return created.value;
};

/** Contrato de AdRepository, para el fake y el adaptador de PostgreSQL. */
export function adRepositoryContract(name: string, setup: () => Promise<AdRepository>) {
  describe(`AdRepository (${name})`, () => {
    let repo: AdRepository;
    const NOW = new Date('2026-06-02T10:00:00.000Z');

    beforeEach(async () => {
      repo = await setup();
    });

    it('guarda un anuncio con su precio y lo lee igual', async () => {
      const ad = anAd({ price: { amountMinor: 4500, currency: 'EUR' } });
      await repo.insert(ad);
      const found = await repo.findById(ad.id);
      expect(found?.toProps()).toEqual(ad.toProps());
      expect(await repo.findById('00000000-0000-7000-8000-00000000ffff')).toBeNull();
    });

    it('actualiza con bloqueo optimista', async () => {
      const ad = anAd();
      await repo.insert(ad);
      const closed = ad.close(NOW);
      expect(await repo.update(closed)).toBe(true);
      expect((await repo.findById(ad.id))?.toProps().status).toBe('closed');
      expect(await repo.update(closed)).toBe(false);
    });

    it('borra solo anuncios propios', async () => {
      const ad = anAd();
      await repo.insert(ad);
      expect(await repo.deleteOwned(ad.id, CONTRACT_BOB)).toBe(false);
      expect(await repo.deleteOwned(ad.id, CONTRACT_ADA)).toBe(true);
      expect(await repo.findById(ad.id)).toBeNull();
    });

    it('el tablón solo enseña los abiertos y sin caducar, y filtra por tipo y texto', async () => {
      const sell = anAd({ title: 'Chrono Trigger' });
      const buy = anAd({ type: 'buy', title: 'Earthbound 100%' });
      const closed = anAd({ title: 'Cerrado' });
      const old = anAd({ title: 'Caducado', now: new Date('2026-01-01T00:00:00.000Z') });
      for (const a of [sell, buy, closed, old]) await repo.insert(a);
      await repo.update(closed.close(NOW));

      const all = await repo.pageOpen({}, NOW, 10);
      expect(all.items.map((a) => a.toProps().title).sort()).toEqual([
        'Chrono Trigger',
        'Earthbound 100%',
      ]);
      expect((await repo.pageOpen({ type: 'buy' }, NOW, 10)).items.map((a) => a.id)).toEqual([
        buy.id,
      ]);
      expect((await repo.pageOpen({ q: 'earth' }, NOW, 10)).items.map((a) => a.id)).toEqual([
        buy.id,
      ]);
      // Los comodines de LIKE se toman literalmente.
      expect((await repo.pageOpen({ q: '100%' }, NOW, 10)).items.map((a) => a.id)).toEqual([
        buy.id,
      ]);
      expect((await repo.pageOpen({ q: '%' }, NOW, 10)).items).toHaveLength(1);
      expect(await repo.countOpenBy(CONTRACT_ADA, NOW)).toBe(2);
    });

    it('pagina el tablón y mis anuncios, del más reciente al más antiguo', async () => {
      const day = (n: number) => new Date(`2026-06-0${String(n)}T10:00:00.000Z`);
      const a = anAd({ now: day(1) });
      const b = anAd({ now: day(2) });
      const c = anAd({ now: day(3), ownerId: CONTRACT_BOB });
      for (const ad of [a, b, c]) await repo.insert(ad);
      const now = new Date('2026-06-10T00:00:00.000Z');

      const page1 = await repo.pageOpen({}, now, 2);
      expect(page1.items.map((x) => x.id)).toEqual([c.id, b.id]);
      const page2 = await repo.pageOpen({}, now, 2, page1.next ?? undefined);
      expect(page2.items.map((x) => x.id)).toEqual([a.id]);
      expect(page2.next).toBeNull();

      const mine = await repo.pageByOwner(CONTRACT_ADA, 10);
      expect(mine.items.map((x) => x.id)).toEqual([b.id, a.id]);
    });

    it('da los precios de los Vendo cerrados con ficha desde una fecha', async () => {
      const price = { amountMinor: 4500, currency: 'EUR' };
      const sold = anAd({ price, catalogEntryId: CONTRACT_ENTRY, ownerId: CONTRACT_BOB });
      const open = anAd({ price, catalogEntryId: CONTRACT_ENTRY });
      const noEntry = anAd({ price });
      const wanted = anAd({ type: 'buy', price, catalogEntryId: CONTRACT_ENTRY });
      for (const ad of [sold, open, noEntry, wanted]) await repo.insert(ad);
      for (const ad of [sold, noEntry, wanted]) await repo.update(ad.close(NOW));

      expect(await repo.closedSalePrices(new Date('2026-06-01T00:00:00.000Z'))).toEqual([
        {
          catalogEntryId: CONTRACT_ENTRY,
          ownerId: CONTRACT_BOB,
          amountMinor: 4500,
          currency: 'EUR',
        },
      ]);
      expect(await repo.closedSalePrices(new Date('2026-06-03T00:00:00.000Z'))).toEqual([]);
    });
  });
}
