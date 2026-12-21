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
            public: true,
            options: [{ value: 'o_done0001', label: 'Terminado' }],
          },
          {
            key: 'cf_hours001',
            label: 'Horas',
            dataType: 'number',
            required: false,
            public: false,
            constraints: { min: 0 },
          },
        ],
        LATER,
      );
      expect(await repo.update(withFields)).toBe(true);
      expect((await repo.findOwned(collection.id, ADA))?.toProps()).toEqual(withFields.toProps());
    });

    it('guarda la visibilidad y solo comparte las colecciones con enlace o públicas', async () => {
      const id = (n: number) => `00000000-0000-7000-8000-00000000c00${String(n)}`;
      const priv = aCollection().withId(id(1)).ownedBy(ADA).build();
      const unlisted = aCollection().withId(id(2)).ownedBy(ADA).withVisibility('unlisted').build();
      const older = aCollection()
        .withId(id(3))
        .ownedBy(ADA)
        .withVisibility('public', new Date('2026-02-01T00:00:00.000Z'))
        .build();
      const newer = aCollection()
        .withId(id(4))
        .ownedBy(ADA)
        .withVisibility('public', new Date('2026-03-01T00:00:00.000Z'))
        .build();
      const bobs = aCollection().withId(id(5)).ownedBy(BOB).withVisibility('public', LATER).build();
      for (const c of [priv, unlisted, older, newer, bobs]) await repo.insert(c);

      expect(await repo.findShared(priv.id)).toBeNull();
      expect((await repo.findShared(unlisted.id))?.toProps()).toEqual(unlisted.toProps());
      expect((await repo.findShared(newer.id))?.toProps()).toEqual(newer.toProps());
      expect((await repo.listPublicByOwner(ADA)).map((c) => c.id)).toEqual([newer.id, older.id]);
      expect(await repo.listPublicByOwner('00000000-0000-7000-8000-000000000003')).toEqual([]);
      const byIds = await repo.findPublicByIds([priv.id, unlisted.id, newer.id, bobs.id]);
      expect(byIds.map((c) => c.id).sort()).toEqual([newer.id, bobs.id].sort());
      expect(await repo.findPublicByIds([])).toEqual([]);
    });

    it('guarda los cambios de visibilidad al actualizar', async () => {
      const collection = aCollection().ownedBy(ADA).build();
      await repo.insert(collection);
      const published = collection.edit({ visibility: 'public' }, LATER);
      if (!published.ok) throw new Error('setup');
      expect(await repo.update(published.value)).toBe(true);
      expect((await repo.findOwned(collection.id, ADA))?.toProps()).toEqual(
        published.value.toProps(),
      );
      expect(await repo.findShared(collection.id)).not.toBeNull();
    });

    it('encuentra lo compartido por el enlace vigente, y por el id solo si es pública', async () => {
      const link = (n: number) => `00000000-0000-7000-8000-00000000d00${String(n)}`;
      const collection = aCollection()
        .ownedBy(ADA)
        .withVisibility('unlisted')
        .withShareId(link(1))
        .build();
      await repo.insert(collection);
      const idOf = async (ref: string) => (await repo.findShared(ref))?.id ?? null;
      expect(await idOf(link(1))).toBe(collection.id);
      expect(await idOf(collection.id)).toBeNull();

      const renewed = collection.renewShareLink(link(2), LATER);
      if (!renewed.ok) throw new Error('setup');
      expect(await repo.update(renewed.value)).toBe(true);
      expect(await idOf(link(1))).toBeNull();
      expect(await idOf(link(2))).toBe(collection.id);

      const published = renewed.value.edit({ visibility: 'public' }, LATER);
      if (!published.ok) throw new Error('setup');
      expect(await repo.update(published.value)).toBe(true);
      expect(await idOf(link(2))).toBe(collection.id);
      expect(await idOf(collection.id)).toBe(collection.id);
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
