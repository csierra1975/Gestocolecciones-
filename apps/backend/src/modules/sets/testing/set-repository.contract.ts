import type { SetRepository } from '../application/ports/ports.js';
import { CollectionSet } from '../domain/collection-set.js';

export const CONTRACT_ADA = '00000000-0000-7000-8000-000000000001';
export const CONTRACT_BOB = '00000000-0000-7000-8000-000000000002';
export const CONTRACT_COLLECTION = '00000000-0000-7000-8000-0000000000c1';
export const CONTRACT_CARD = '00000000-0000-7000-8000-00000000e001';

let counter = 0;

export const aSet = (overrides: { ownerId?: string; now?: Date; name?: string } = {}) => {
  const created = CollectionSet.create({
    id: `00000000-0000-7000-8000-00000000f${String(++counter).padStart(3, '0')}`,
    ownerId: overrides.ownerId ?? CONTRACT_ADA,
    collectionId: CONTRACT_COLLECTION,
    name: overrides.name ?? 'Zelda',
    entries: [{ title: 'Ocarina of Time' }, { title: 'Majora', catalogEntryId: CONTRACT_CARD }],
    now: overrides.now ?? new Date('2026-06-01T10:00:00.000Z'),
  });
  if (!created.ok) throw new Error('setup');
  return created.value;
};

/** Contrato de SetRepository, para el fake y el adaptador de PostgreSQL. */
export function setRepositoryContract(name: string, setup: () => Promise<SetRepository>) {
  describe(`SetRepository (${name})`, () => {
    let repo: SetRepository;

    beforeEach(async () => {
      repo = await setup();
    });

    it('guarda un set con sus entradas y solo lo recupera su dueña', async () => {
      const set = aSet();
      await repo.insert(set);
      expect((await repo.findOwned(set.id, CONTRACT_ADA))?.toProps()).toEqual(set.toProps());
      expect(await repo.findOwned(set.id, CONTRACT_BOB)).toBeNull();
    });

    it('guarda los cambios de un set', async () => {
      const set = aSet();
      await repo.insert(set);
      const replaced = set.replace({ name: 'Mario', entries: [{ title: 'Odyssey' }] });
      if (!replaced.ok) throw new Error('setup');
      await repo.save(replaced.value);
      expect((await repo.findOwned(set.id, CONTRACT_ADA))?.toProps()).toMatchObject({
        name: 'Mario',
        entries: [{ title: 'Odyssey', catalogEntryId: null }],
      });
    });

    it('lista y cuenta solo los de una persona, del más reciente al más antiguo', async () => {
      const old = aSet({ now: new Date('2026-06-01T10:00:00.000Z') });
      const recent = aSet({ now: new Date('2026-06-02T10:00:00.000Z') });
      await repo.insert(old);
      await repo.insert(recent);
      await repo.insert(aSet({ ownerId: CONTRACT_BOB }));
      expect((await repo.listByOwner(CONTRACT_ADA)).map((s) => s.id)).toEqual([recent.id, old.id]);
      expect(await repo.countByOwner(CONTRACT_ADA)).toBe(2);
    });

    it('borra solo lo propio', async () => {
      const set = aSet();
      await repo.insert(set);
      expect(await repo.deleteOwned(set.id, CONTRACT_BOB)).toBe(false);
      expect(await repo.deleteOwned(set.id, CONTRACT_ADA)).toBe(true);
      expect(await repo.deleteOwned(set.id, CONTRACT_ADA)).toBe(false);
    });
  });
}
