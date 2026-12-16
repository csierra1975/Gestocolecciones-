import type { PhotoRepository } from '../application/ports/photo-repository.js';
import { aPhoto, PHOTO_ITEM, PHOTO_OWNER } from './photo.builder.js';

export const CONTRACT_OTHER_ITEM = '00000000-0000-7000-8000-0000000a0002';
const BOB = '00000000-0000-7000-8000-000000000002';

export interface PhotoRepositoryFixture {
  readonly repo: PhotoRepository;
  /** Borra el ítem: sus fotos quedan huérfanas (en PostgreSQL, por la clave foránea). */
  removeItem(itemId: string): Promise<void>;
}

/**
 * Contrato de PhotoRepository, para el fake y el adaptador de PostgreSQL. Necesita que
 * existan los ítems PHOTO_ITEM y CONTRACT_OTHER_ITEM, de PHOTO_OWNER.
 */
export function photoRepositoryContract(
  name: string,
  setup: () => Promise<PhotoRepositoryFixture>,
) {
  describe(`PhotoRepository (${name})`, () => {
    let f: PhotoRepositoryFixture;

    beforeEach(async () => {
      f = await setup();
    });

    it('guarda y lista las fotos de un ítem, de la más antigua a la más reciente', async () => {
      const second = aPhoto({ createdAt: new Date('2026-02-02T00:00:00Z') });
      const first = aPhoto({ createdAt: new Date('2026-02-01T00:00:00Z') });
      await f.repo.insert(second);
      await f.repo.insert(first);
      await f.repo.insert(aPhoto({ itemId: CONTRACT_OTHER_ITEM }));

      const listed = await f.repo.listByItem(PHOTO_ITEM, PHOTO_OWNER);
      expect(listed.map((p) => p.id)).toEqual([first.id, second.id]);
      expect(listed[0]?.toProps()).toEqual(first.toProps());
      expect(await f.repo.countByItem(PHOTO_ITEM)).toBe(2);
      expect(await f.repo.listByItem(PHOTO_ITEM, BOB)).toEqual([]);
    });

    it('encuentra una foto solo con su ítem y su propietario, y la borra', async () => {
      const photo = aPhoto();
      await f.repo.insert(photo);
      expect((await f.repo.findOwned(photo.id, PHOTO_ITEM, PHOTO_OWNER))?.id).toBe(photo.id);
      expect(await f.repo.findOwned(photo.id, CONTRACT_OTHER_ITEM, PHOTO_OWNER)).toBeNull();
      expect(await f.repo.findOwned(photo.id, PHOTO_ITEM, BOB)).toBeNull();

      await f.repo.delete(photo.id);
      expect(await f.repo.findOwned(photo.id, PHOTO_ITEM, PHOTO_OWNER)).toBeNull();
    });

    it('guarda el componente y los defectos de una foto, y los conserva al listarla', async () => {
      const photo = aPhoto();
      await f.repo.insert(photo);
      const tagged = photo.tagged('box', ['dented', 'faded']);
      if (!tagged.ok) throw new Error('setup');
      await f.repo.saveTags(tagged.value);
      const found = await f.repo.findOwned(photo.id, PHOTO_ITEM, PHOTO_OWNER);
      expect(found?.toProps()).toMatchObject({ component: 'box', defects: ['dented', 'faded'] });
      const cleared = tagged.value.tagged(null, []);
      if (!cleared.ok) throw new Error('setup');
      await f.repo.saveTags(cleared.value);
      expect((await f.repo.listByItem(PHOTO_ITEM, PHOTO_OWNER))[0]?.toProps()).toMatchObject({
        component: null,
        defects: [],
      });
    });

    it('al borrar el ítem, sus fotos pasan a la lista de huérfanas', async () => {
      const photo = aPhoto();
      const kept = aPhoto({ itemId: CONTRACT_OTHER_ITEM });
      await f.repo.insert(photo);
      await f.repo.insert(kept);
      expect(await f.repo.listOrphans(10)).toEqual([]);

      await f.removeItem(PHOTO_ITEM);
      const orphans = await f.repo.listOrphans(10);
      expect(orphans.map((p) => p.id)).toEqual([photo.id]);
      expect(orphans[0]?.storageKey).toBe(photo.storageKey);
      expect(await f.repo.countByItem(PHOTO_ITEM)).toBe(0);
    });
  });
}
