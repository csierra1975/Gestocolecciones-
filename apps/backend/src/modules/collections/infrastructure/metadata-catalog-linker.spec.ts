import {
  ExternalServiceUnavailableError,
  NotFoundError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok } from '../../../shared-kernel/domain/result.js';
import { CatalogEntry, type ImportCatalogEntryCommand } from '../../catalog/index.js';
import {
  gameSnapshotSource,
  GetWorkSnapshot,
  movieSnapshotSource,
  type GameDetails,
  type MovieDetails,
} from '../../metadata/index.js';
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
  tags: ['Adventure'],
  developers: ['Team Ico'],
  publishers: ['Sony Computer Entertainment'],
};

const MOVIE: MovieDetails = {
  provider: 'tmdb',
  externalId: '78',
  title: 'Blade Runner',
  originalTitle: null,
  releaseYear: 1982,
  posterUrl: 'https://image.tmdb.org/t/p/w342/poster.jpg',
  sourceUrl: 'https://www.themoviedb.org/movie/78',
  summary: 'Replicantes.',
  releaseDate: '1982-06-25',
  runtimeMinutes: 117,
  genres: ['Ciencia ficción'],
  directors: ['Ridley Scott'],
  cast: ['Harrison Ford'],
};

/** Metadatos por tipo: juegos y películas responden con su ficha o con el error dado. */
const snapshots = (games: { execute: GameExecute }, movies?: { execute: MovieExecute }) =>
  new GetWorkSnapshot([
    gameSnapshotSource('videogames', games),
    movieSnapshotSource(movies ?? { execute: () => Promise.resolve(ok(MOVIE)) }),
  ]);
type GameExecute = Parameters<typeof gameSnapshotSource>[1]['execute'];
type MovieExecute = Parameters<typeof movieSnapshotSource>[0]['execute'];

const importing = (imported: ImportCatalogEntryCommand[]) => ({
  execute: (command: ImportCatalogEntryCommand) => {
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
});

const request = { provider: 'igdb', externalId: '1972', typeId: 'videogames', kind: 'game' };

describe('MetadataCatalogLinker', () => {
  it('importa la ficha del proveedor con los datos de la obra y su atribución', async () => {
    const imported: ImportCatalogEntryCommand[] = [];
    const linker = new MetadataCatalogLinker(
      snapshots({ execute: () => Promise.resolve(ok(GAME)) }),
      importing(imported),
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
          tags: GAME.tags,
        },
      },
    ]);
  });

  it.each([new NotFoundError('game_not_found'), new ExternalServiceUnavailableError('igdb')])(
    'propaga el error del proveedor sin importar nada (%#)',
    async (error) => {
      let imports = 0;
      const linker = new MetadataCatalogLinker(
        snapshots({ execute: () => Promise.resolve(err(error)) }),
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

  it('importa una película con sus datos si la colección es de películas', async () => {
    const imported: ImportCatalogEntryCommand[] = [];
    const linker = new MetadataCatalogLinker(
      snapshots({ execute: () => Promise.reject(new Error('no es un juego')) }),
      importing(imported),
    );

    const result = await linker.link({
      provider: 'tmdb',
      externalId: '78',
      typeId: 'movies',
      kind: 'movie',
    });

    expect(result.ok).toBe(true);
    expect(imported).toEqual([
      {
        typeId: 'movies',
        kind: 'movie',
        provider: 'tmdb',
        externalId: '78',
        url: MOVIE.sourceUrl,
        title: MOVIE.title,
        data: {
          summary: MOVIE.summary,
          releaseDate: MOVIE.releaseDate,
          genres: MOVIE.genres,
          coverUrl: MOVIE.posterUrl,
          originalTitle: null,
          runtimeMinutes: 117,
          directors: MOVIE.directors,
          cast: MOVIE.cast,
        },
      },
    ]);
  });

  it('no enlaza obras de un tipo de colección sin alta asistida', async () => {
    const linker = new MetadataCatalogLinker(
      snapshots({ execute: () => Promise.resolve(ok(GAME)) }),
      importing([]),
    );

    const result = await linker.link({ ...request, typeId: 'books' });

    expect(result.ok ? null : result.error.code).toBe('metadata.type_unsupported');
  });
});
