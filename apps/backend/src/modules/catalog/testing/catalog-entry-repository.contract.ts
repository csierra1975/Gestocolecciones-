import type { CatalogEntryRepository } from '../application/ports/catalog-entry-repository.js';
import { CatalogEntry } from '../domain/catalog-entry.js';

const anEntry = (
  id: string,
  externalId: string,
  title = 'Shadow of the Colossus',
  fetchedAt: Date | null = new Date('2026-12-14T10:00:00.000Z'),
) =>
  CatalogEntry.restore({
    id,
    typeId: 'videogames',
    kind: 'game',
    title,
    data: { summary: 'Dieciséis colosos.', genres: ['Adventure'] },
    externalRefs: [
      { provider: 'igdb', externalId, url: `https://www.igdb.com/games/${externalId}` },
    ],
    fetchedAt,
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

    it('resume varias fichas a la vez: portada, año, proveedor y los datos pedidos', async () => {
      const id = '01940000-0000-7000-8000-00000000e001';
      const bare = '01940000-0000-7000-8000-00000000e002';
      await repo.insertOrGetExisting(
        CatalogEntry.restore({
          id,
          typeId: 'videogames',
          kind: 'game',
          title: 'Ico',
          data: {
            coverUrl: 'https://images.igdb.com/ico.jpg',
            releaseDate: '2001-09-24',
            setName: 'Team Ico',
            hp: 60,
            authors: ['Fumito Ueda'],
          },
          externalRefs: [{ provider: 'igdb', externalId: '7', url: null }],
          fetchedAt: null,
        }),
      );
      await repo.insertOrGetExisting(anEntry(bare, '8'));
      const found = await repo.findSummaries(
        [bare, id, '01940000-0000-7000-8000-00000000efff'],
        ['setName', 'hp', 'authors', 'missing'],
      );
      expect(found.toSorted((a, b) => a.id.localeCompare(b.id))).toEqual([
        {
          id,
          coverUrl: 'https://images.igdb.com/ico.jpg',
          releaseYear: 2001,
          provider: 'igdb',
          facts: { setName: 'Team Ico', authors: ['Fumito Ueda'] },
        },
        { id: bare, coverUrl: null, releaseYear: null, provider: 'igdb', facts: {} },
      ]);
    });

    it('encuentra las fichas de un tipo por su ISBN, también tras un refresco', async () => {
      const aBook = (id: string, externalId: string, isbn13: string | null) =>
        CatalogEntry.restore({
          id,
          typeId: 'books',
          kind: 'book',
          title: 'La sombra del viento',
          data: { isbn13, releaseYear: 2016 },
          externalRefs: [{ provider: 'openlibrary', externalId, url: null }],
          fetchedAt: null,
        });
      const first = await repo.insertOrGetExisting(
        aBook('01940000-0000-7000-8000-00000000e001', 'OL1M', '9788408163435'),
      );
      const second = await repo.insertOrGetExisting(
        aBook('01940000-0000-7000-8000-00000000e002', 'OL2M', '9788408163435'),
      );
      await repo.insertOrGetExisting(aBook('01940000-0000-7000-8000-00000000e003', 'OL3M', null));
      const find = async (value: string, typeId = 'books', limit = 5) =>
        (await repo.findByIdentifier({ typeId, scheme: 'isbn13', value, limit })).map((e) => e.id);

      expect(await find('9788408163435')).toEqual([first.id, second.id]);
      expect(await find('9788408163435', 'books', 1)).toEqual([first.id]);
      expect(await find('9788408163435', 'videogames')).toEqual([]);
      expect((await repo.findSummaries([first.id], []))[0]?.releaseYear).toBe(2016);

      await repo.update(
        first.refreshed(
          {
            provider: 'openlibrary',
            title: first.title,
            url: null,
            data: { isbn13: '9788408043645' },
          },
          new Date('2026-12-20T08:00:00.000Z'),
        ),
      );
      expect(await find('9788408163435')).toEqual([second.id]);
      expect(await find('9788408043645')).toEqual([first.id]);
    });

    it('devuelve null si no existe', async () => {
      expect(await repo.findById('01940000-0000-7000-8000-00000000efff')).toBeNull();
      expect(await repo.findByExternalRef('igdb', '0')).toBeNull();
    });

    it('lista las fichas sin consultar desde una fecha, de la más antigua a la más reciente', async () => {
      await repo.insertOrGetExisting(
        anEntry('01940000-0000-7000-8000-00000000e001', '1', 'Reciente', new Date('2026-12-10')),
      );
      await repo.insertOrGetExisting(
        anEntry('01940000-0000-7000-8000-00000000e002', '2', 'Antigua', new Date('2026-01-01')),
      );
      await repo.insertOrGetExisting(
        anEntry('01940000-0000-7000-8000-00000000e003', '3', 'Media', new Date('2026-06-01')),
      );

      const stale = await repo.findStale(new Date('2026-12-01'), 10);
      expect(stale.map((entry) => entry.title)).toEqual(['Antigua', 'Media']);
      expect(await repo.findStale(new Date('2026-12-01'), 1)).toHaveLength(1);
    });

    it('actualiza los datos refrescados de una ficha', async () => {
      const entry = await repo.insertOrGetExisting(
        anEntry('01940000-0000-7000-8000-00000000e001', '1972'),
      );
      const at = new Date('2026-12-20T08:00:00.000Z');

      await repo.update(
        entry.refreshed(
          {
            provider: 'igdb',
            title: 'Shadow of the Colossus (2005)',
            url: 'https://www.igdb.com/games/sotc',
            data: { summary: 'Nueva sinopsis.' },
          },
          at,
        ),
      );

      const found = await repo.findByExternalRef('igdb', '1972');
      expect(found?.title).toBe('Shadow of the Colossus (2005)');
      expect(found?.normalizedTitle).toBe('shadow of the colossus 2005');
      expect(found?.data).toEqual({ summary: 'Nueva sinopsis.', genres: ['Adventure'] });
      expect(found?.externalRefs[0]?.url).toBe('https://www.igdb.com/games/sotc');
      expect(found?.fetchedAt?.toISOString()).toBe(at.toISOString());
      expect(await repo.findStale(new Date('2026-12-15'), 10)).toHaveLength(0);
    });

    it('busca fichas por parecido del título, de la más parecida a la menos', async () => {
      await repo.insertOrGetExisting(anEntry('01940000-0000-7000-8000-00000000e001', '1972'));
      await repo.insertOrGetExisting(
        anEntry('01940000-0000-7000-8000-00000000e002', '2001', 'Shadow of the Colossus HD'),
      );
      await repo.insertOrGetExisting(
        anEntry('01940000-0000-7000-8000-00000000e003', '3003', 'Super Mario Galaxy'),
      );
      const search = (normalizedTitle: string, typeId = 'videogames') =>
        repo.searchByTitle({ typeId, normalizedTitle, minSimilarity: 0.6, limit: 5 });

      const found = await search('shadow of the colossus');

      expect(found.map((entry) => entry.title)).toEqual([
        'Shadow of the Colossus',
        'Shadow of the Colossus HD',
      ]);
      expect(found[0]?.externalRefs[0]?.externalId).toBe('1972');
      // Con errores de lectura sueltos sigue encontrando; con otro juego parecido, no.
      expect((await search('shadow of the colosus'))[0]?.title).toBe('Shadow of the Colossus');
      expect(await search('super mario odyssey')).toEqual([]);
      expect(await search('shadow of the colossus', 'books')).toEqual([]);
    });
  });
}
