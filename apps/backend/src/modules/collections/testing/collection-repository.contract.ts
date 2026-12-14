import type { CollectionRepository } from '../application/ports/collection-repository.js';
import { aCollection } from './collection.builder.js';

const ADA = '00000000-0000-7000-8000-000000000001';
const BOB = '00000000-0000-7000-8000-000000000002';
const LATER = new Date('2026-06-01T00:00:00.000Z');

/**
 * Contrato de CollectionRepository. `setup` devuelve un repositorio vacío en el que existen
 * los usuarios ADA y BOB.
 */
export function collectionRepositoryContract(
  name: string,
  setup: () => Promise<CollectionRepository>,
) {
  describe(`CollectionRepository (${name})`, () => {
    let repo: CollectionRepository;

    beforeEach(async () => {
      repo = await setup();
    });

    it('guarda y encuentra una colección solo para su propietario', async () => {
      const collection = aCollection().ownedBy(ADA).build();
      await repo.insert(collection);
      expect((await repo.findOwned(collection.id, ADA))?.toProps()).toEqual(collection.toProps());
      expect(await repo.findOwned(collection.id, BOB)).toBeNull();
    });

    it('lista las colecciones del usuario, de la más reciente a la más antigua', async () => {
      const old = aCollection().withId('00000000-0000-7000-8000-00000000c001').ownedBy(ADA).build();
      const recent = aCollection()
        .withId('00000000-0000-7000-8000-00000000c002')
        .ownedBy(ADA)
        .createdAt(LATER)
        .build();
      const other = aCollection()
        .withId('00000000-0000-7000-8000-00000000c003')
        .ownedBy(BOB)
        .build();
      for (const c of [old, recent, other]) await repo.insert(c);
      expect((await repo.listOwned(ADA)).map((c) => c.id)).toEqual([recent.id, old.id]);
    });

    it('actualiza con bloqueo optimista', async () => {
      const collection = aCollection().ownedBy(ADA).build();
      await repo.insert(collection);
      const edited = collection.edit({ name: 'Retro' }, LATER);
      if (!edited.ok) throw new Error('setup');
      expect(await repo.update(edited.value)).toBe(true);
      expect((await repo.findOwned(collection.id, ADA))?.toProps()).toEqual(edited.value.toProps());
      // Una segunda edición basada en la versión antigua pierde.
      const stale = collection.edit({ name: 'Otra' }, LATER);
      if (!stale.ok) throw new Error('setup');
      expect(await repo.update(stale.value)).toBe(false);
    });

    it('guarda los campos personalizados', async () => {
      const collection = aCollection().ownedBy(ADA).build();
      await repo.insert(collection);
      const withFields = collection.withCustomFields(
        [
          {
            key: 'cf_state001',
            label: 'Estado de juego',
            dataType: 'select',
            required: true,
            options: [{ value: 'o_done0001', label: 'Terminado' }],
          },
          {
            key: 'cf_hours001',
            label: 'Horas',
            dataType: 'number',
            required: false,
            constraints: { min: 0 },
          },
        ],
        LATER,
      );
      expect(await repo.update(withFields)).toBe(true);
      expect((await repo.findOwned(collection.id, ADA))?.toProps()).toEqual(withFields.toProps());
    });

    it('borra solo las colecciones propias', async () => {
      const collection = aCollection().ownedBy(ADA).build();
      await repo.insert(collection);
      expect(await repo.deleteOwned(collection.id, BOB)).toBe(false);
      expect(await repo.deleteOwned(collection.id, ADA)).toBe(true);
      expect(await repo.findOwned(collection.id, ADA)).toBeNull();
      expect(await repo.deleteOwned(collection.id, ADA)).toBe(false);
    });
  });
}
