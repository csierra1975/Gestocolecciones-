import {
  ExternalServiceUnavailableError,
  NotFoundError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok } from '../../../shared-kernel/domain/result.js';
import { CatalogEntry, type ImportCatalogEntryCommand } from '../../catalog/index.js';
import type { GameDetails } from '../../metadata/index.js';
import { MetadataCatalogLinker } from './metadata-catalog-linker.js';

const GAME: GameDetails = {
  provider: 'igdb',
  externalId: '1972',
  title: 'Shadow of the Colossus',
  releaseYear: 2005,
  platformIds: ['01940000-0000-7000-8000-000000000202'],
  coverUrl: 'https://images.igdb.com/igdb/image/upload/t_cover_big/co1xyq.jpg',
  sourceUrl: 'https://www.igdb.com/games/shadow-of-the-colossus',
  summary: 'Dieciséis colosos.',
  releaseDate: '2005-10-18',
  genres: ['Adventure'],
  developers: ['Team Ico'],
  publishers: ['Sony Computer Entertainment'],
};

const request = { provider: 'igdb', externalId: '1972', typeId: 'videogames', kind: 'game' };

describe('MetadataCatalogLinker', () => {
  it('importa la ficha del proveedor con los datos de la obra y su atribución', async () => {
    const imported: ImportCatalogEntryCommand[] = [];
    const linker = new MetadataCatalogLinker(
      { execute: () => Promise.resolve(ok(GAME)) },
      {
        execute: (command) => {
          imported.push(command);
          return Promise.resolve(
            CatalogEntry.restore({
              id: 'entry-1',
              typeId: command.typeId,
              kind: command.kind,
              title: command.title,
              data: command.data,
              externalRefs: [],
              fetchedAt: null,
            }),
          );
        },
      },
    );

    const result = await linker.link(request);

    expect(result).toEqual({ ok: true, value: { catalogEntryId: 'entry-1' } });
    expect(imported).toEqual([
      {
        typeId: 'videogames',
        kind: 'game',
        provider: 'igdb',
        externalId: '1972',
        url: GAME.sourceUrl,
        title: GAME.title,
        data: {
          summary: GAME.summary,
          releaseDate: GAME.releaseDate,
          genres: GAME.genres,
          developers: GAME.developers,
          publishers: GAME.publishers,
          coverUrl: GAME.coverUrl,
          platformIds: GAME.platformIds,
        },
      },
    ]);
  });

  it.each([new NotFoundError('game_not_found'), new ExternalServiceUnavailableError('igdb')])(
    'propaga el error del proveedor sin importar nada (%#)',
    async (error) => {
      let imports = 0;
      const linker = new MetadataCatalogLinker(
        { execute: () => Promise.resolve(err(error)) },
        {
          execute: () => {
            imports++;
            return Promise.reject(new Error('no debería importar'));
          },
        },
      );

      expect(await linker.link(request)).toEqual({ ok: false, error });
      expect(imports).toBe(0);
    },
  );
});
