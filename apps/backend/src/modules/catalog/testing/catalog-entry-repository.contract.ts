import type { CatalogEntryRepository } from '../application/ports/catalog-entry-repository.js';
import { CatalogEntry } from '../domain/catalog-entry.js';

const anEntry = (id: string, externalId: string, title = 'Shadow of the Colossus') =>
  CatalogEntry.restore({
    id,
    typeId: 'videogames',
    kind: 'game',
    title,
    data: { summary: 'Dieciséis colosos.', genres: ['Adventure'] },
    externalRefs: [
      { provider: 'igdb', externalId, url: `https://www.igdb.com/games/${externalId}` },
    ],
    fetchedAt: new Date('2026-12-14T10:00:00.000Z'),
  });

/** Contrato de CatalogEntryRepository: `setup` devuelve un repositorio vacío. */
export function catalogEntryRepositoryContract(
  name: string,
  setup: () => Promise<CatalogEntryRepository>,
): void {
  describe(`CatalogEntryRepository (${name})`, () => {
    let repo: CatalogEntryRepository;

    beforeEach(async () => {
      repo = await setup();
    });

    it('guarda y recupera una ficha por id y por referencia externa', async () => {
      const entry = anEntry('01940000-0000-7000-8000-00000000e001', '1972');

      const saved = await repo.insertOrGetExisting(entry);

      expect(saved.id).toBe(entry.id);
      for (const found of [
        await repo.findById(entry.id),
        await repo.findByExternalRef('igdb', '1972'),
      ]) {
        expect(found?.title).toBe('Shadow of the Colossus');
        expect(found?.data).toEqual(entry.data);
        expect(found?.externalRefs).toEqual(entry.externalRefs);
        expect(found?.fetchedAt?.toISOString()).toBe('2026-12-14T10:00:00.000Z');
      }
    });

    it('no duplica la misma obra: devuelve la que ya existía', async () => {
      const first = await repo.insertOrGetExisting(
        anEntry('01940000-0000-7000-8000-00000000e001', '1972'),
      );
      const second = await repo.insertOrGetExisting(
        anEntry('01940000-0000-7000-8000-00000000e002', '1972', 'Otra copia'),
      );

      expect(second.id).toBe(first.id);
      expect(await repo.findById('01940000-0000-7000-8000-00000000e002')).toBeNull();
    });

    it('devuelve null si no existe', async () => {
      expect(await repo.findById('01940000-0000-7000-8000-00000000efff')).toBeNull();
      expect(await repo.findByExternalRef('igdb', '0')).toBeNull();
    });
  });
}
