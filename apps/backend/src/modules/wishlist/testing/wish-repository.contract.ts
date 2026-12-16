import type { WishRepository } from '../application/ports/wish-repository.js';
import { Wish } from '../domain/wish.js';

export const CONTRACT_ADA = '00000000-0000-7000-8000-000000000001';
export const CONTRACT_BOB = '00000000-0000-7000-8000-000000000002';
export const CONTRACT_ENTRY = '00000000-0000-7000-8000-00000000e001';

const T0 = new Date('2026-06-01T10:00:00.000Z');
let counter = 0;

export const aWish = (
  overrides: {
    ownerId?: string;
    title?: string;
    catalogEntryId?: string;
    maxPrice?: { amountMinor: number; currency: string };
    now?: Date;
  } = {},
): Wish => {
  const created = Wish.create({
    id: `00000000-0000-7000-8000-00000000f${String(++counter).padStart(3, '0')}`,
    ownerId: overrides.ownerId ?? CONTRACT_ADA,
    title: overrides.title ?? 'Chrono Trigger',
    now: overrides.now ?? T0,
    ...(overrides.catalogEntryId ? { catalogEntryId: overrides.catalogEntryId } : {}),
    ...(overrides.maxPrice ? { maxPrice: overrides.maxPrice } : {}),
  });
  if (!created.ok) throw new Error('setup');
  return created.value;
};

/** Contrato de WishRepository, para el fake y el adaptador de PostgreSQL. */
export function wishRepositoryContract(name: string, setup: () => Promise<WishRepository>) {
  describe(`WishRepository (${name})`, () => {
    let repo: WishRepository;

    beforeEach(async () => {
      repo = await setup();
    });

    it('guarda un deseo con su ficha y precio máximo y lo lista igual', async () => {
      const wish = aWish({
        catalogEntryId: CONTRACT_ENTRY,
        maxPrice: { amountMinor: 4500, currency: 'EUR' },
      });
      await repo.insert(wish);
      const [found] = await repo.listByOwner(CONTRACT_ADA);
      expect(found?.toProps()).toEqual(wish.toProps());
    });

    it('lista del más reciente al más antiguo y solo lo propio, y cuenta', async () => {
      const old = aWish({ title: 'Viejo', now: new Date('2026-05-01T00:00:00.000Z') });
      const recent = aWish({ title: 'Nuevo' });
      await repo.insert(old);
      await repo.insert(recent);
      await repo.insert(aWish({ ownerId: CONTRACT_BOB }));
      expect((await repo.listByOwner(CONTRACT_ADA)).map((w) => w.toProps().title)).toEqual([
        'Nuevo',
        'Viejo',
      ]);
      expect(await repo.countByOwner(CONTRACT_ADA)).toBe(2);
      expect(await repo.countByOwner(CONTRACT_BOB)).toBe(1);
    });

    it('borra solo deseos propios', async () => {
      const wish = aWish();
      await repo.insert(wish);
      expect(await repo.deleteOwned(wish.id, CONTRACT_BOB)).toBe(false);
      expect(await repo.deleteOwned(wish.id, CONTRACT_ADA)).toBe(true);
      expect(await repo.deleteOwned(wish.id, CONTRACT_ADA)).toBe(false);
    });

    it('encuentra los deseos de una ficha, de cualquier persona', async () => {
      await repo.insert(aWish({ catalogEntryId: CONTRACT_ENTRY }));
      await repo.insert(aWish({ ownerId: CONTRACT_BOB, catalogEntryId: CONTRACT_ENTRY }));
      await repo.insert(aWish());
      expect(await repo.findByCatalogEntry(CONTRACT_ENTRY)).toHaveLength(2);
    });
  });
}
