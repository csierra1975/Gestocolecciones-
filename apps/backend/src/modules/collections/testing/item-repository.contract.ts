import type { ItemRepository } from '../application/ports/item-repository.js';
import { Money } from '../../../shared-kernel/domain/money.js';
import { anItem } from './item.builder.js';

export const CONTRACT_ADA = '00000000-0000-7000-8000-000000000001';
export const CONTRACT_BOB = '00000000-0000-7000-8000-000000000002';
/** Colecciones que deben existir: la primera de ADA y la segunda de BOB. */
export const CONTRACT_COLLECTIONS = [
  '00000000-0000-7000-8000-00000000c001',
  '00000000-0000-7000-8000-00000000c002',
] as const;

const LATER = new Date('2026-06-01T00:00:00.000Z');

/** Contrato de ItemRepository, para el fake y el adaptador de PostgreSQL. */
export function itemRepositoryContract(name: string, setup: () => Promise<ItemRepository>) {
  describe(`ItemRepository (${name})`, () => {
    let repo: ItemRepository;
    const [adaCollection, bobCollection] = CONTRACT_COLLECTIONS;

    beforeEach(async () => {
      repo = await setup();
    });

    it('guarda un ítem completo y lo lee igual', async () => {
      const price = Money.of(2995, 'JPY');
      if (!price.ok) throw new Error('setup');
      const item = anItem()
        .inCollection(adaCollection)
        .ownedBy(CONTRACT_ADA)
        .with({
          description: 'Con manual',
          status: 'lent',
          quantity: 2,
          acquiredAt: '2024-02-29',
          tags: ['rpg', 'joya'],
          purchasePrice: price.value,
          purchasePlace: 'Akihabara',
          condition: {
            grade: 'very_good',
            components: [{ component: 'box', grade: 'good' }],
            defects: [{ defect: 'sun_fade', component: 'box' }],
          },
        })
        .build();
      await repo.insert(item);
      const found = await repo.findOwned(adaCollection, item.id, CONTRACT_ADA);
      expect(found?.toProps()).toEqual(item.toProps());
    });

    it('no devuelve ítems de otra colección ni de otro usuario', async () => {
      const item = anItem().inCollection(adaCollection).ownedBy(CONTRACT_ADA).build();
      await repo.insert(item);
      expect(await repo.findOwned(adaCollection, item.id, CONTRACT_BOB)).toBeNull();
      expect(await repo.findOwned(bobCollection, item.id, CONTRACT_ADA)).toBeNull();
    });

    it('actualiza con bloqueo optimista', async () => {
      const item = anItem().inCollection(adaCollection).ownedBy(CONTRACT_ADA).build();
      await repo.insert(item);
      const context = {
        platformId: item.platformId,
        conditionCatalog: { components: [], defects: [] },
      };
      const edited = item.edit({ ...item.details(), title: 'FFX' }, context, LATER);
      if (!edited.ok) throw new Error('setup');
      expect(await repo.update(edited.value)).toBe(true);
      expect((await repo.findOwned(adaCollection, item.id, CONTRACT_ADA))?.toProps()).toEqual(
        edited.value.toProps(),
      );
      const stale = item.edit({ ...item.details(), title: 'Otro' }, context, LATER);
      if (!stale.ok) throw new Error('setup');
      expect(await repo.update(stale.value)).toBe(false);
    });

    it('borra solo ítems propios de la colección indicada', async () => {
      const item = anItem().inCollection(adaCollection).ownedBy(CONTRACT_ADA).build();
      await repo.insert(item);
      expect(await repo.deleteOwned(adaCollection, item.id, CONTRACT_BOB)).toBe(false);
      expect(await repo.deleteOwned(bobCollection, item.id, CONTRACT_ADA)).toBe(false);
      expect(await repo.deleteOwned(adaCollection, item.id, CONTRACT_ADA)).toBe(true);
      expect(await repo.findOwned(adaCollection, item.id, CONTRACT_ADA)).toBeNull();
    });
  });
}
