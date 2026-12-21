import * as z from 'zod';
import type {
  CatalogEntry,
  FindCatalogEntryByExternalRef,
  SearchCatalogEntries,
} from '../../../catalog/index.js';
import type {
  LocalGameCandidate,
  LocalGameCatalog,
} from '../../application/ports/local-game-catalog.js';
import type { GameDetails } from '../../domain/game-metadata.js';

/** Tipo de colección de las fichas de juegos. */
const GAMES_TYPE_ID = 'videogames';
/** Proveedores por orden de preferencia para citar una ficha con varias referencias. */
const PREFERRED_PROVIDERS = ['igdb', 'rawg'];

const strings = z.array(z.string()).catch([]);
/** Datos que guarda `catalogDataOf`; las fichas antiguas o incompletas se leen con defectos. */
const gameDataSchema = z.object({
  summary: z.string().nullable().catch(null),
  releaseDate: z.iso.date().nullable().catch(null),
  genres: strings,
  developers: strings,
  publishers: strings,
  coverUrl: z.url().nullable().catch(null),
  platformIds: strings,
  tags: strings,
});

/**
 * Juegos del catálogo compartido (módulo catalog) como fichas de metadatos: el mismo formato
 * que da un proveedor, citando al proveedor del que salieron los datos (ADR 028).
 */
export class CatalogLocalGames implements LocalGameCatalog {
  constructor(
    private readonly searchEntries: Pick<SearchCatalogEntries, 'execute'>,
    private readonly findEntry: Pick<FindCatalogEntryByExternalRef, 'execute'>,
  ) {}

  async search(
    title: string,
    platformId: string | null,
    limit: number,
  ): Promise<readonly LocalGameCandidate[]> {
    const entries = await this.searchEntries.execute({ typeId: GAMES_TYPE_ID, title, limit });
    return entries
      .flatMap((entry) => {
        const provider = preferredProvider(entry);
        const game = provider ? toDetails(entry, provider) : null;
        return game ? [toCandidate(game, Array.isArray(entry.data['tags']))] : [];
      })
      .filter((game) => platformId === null || game.platformIds.includes(platformId));
  }

  async details(provider: string, externalId: string): Promise<GameDetails | null> {
    const entry = await this.findEntry.execute({ provider, externalId });
    return entry && entry.typeId === GAMES_TYPE_ID ? toDetails(entry, provider) : null;
  }
}

function preferredProvider(entry: CatalogEntry): string | null {
  const withUrl = entry.externalRefs.filter((ref) => ref.url !== null);
  const preferred = PREFERRED_PROVIDERS.find((id) => withUrl.some((ref) => ref.provider === id));
  return preferred ?? withUrl[0]?.provider ?? null;
}

function toDetails(entry: CatalogEntry, provider: string): GameDetails | null {
  const ref = entry.referenceFor(provider);
  // Sin página del proveedor no se puede citar: mejor preguntar al proveedor.
  if (!ref?.url) return null;
  const data = gameDataSchema.parse(entry.data);
  return {
    provider,
    externalId: ref.externalId,
    title: entry.title,
    releaseYear: data.releaseDate ? Number(data.releaseDate.slice(0, 4)) : null,
    platformIds: data.platformIds,
    coverUrl: data.coverUrl,
    sourceUrl: ref.url,
    summary: data.summary,
    releaseDate: data.releaseDate,
    genres: data.genres,
    developers: data.developers,
    publishers: data.publishers,
    // Las fichas guardadas antes de las etiquetas (ADR 073) solo tienen géneros.
    tags: data.tags.length > 0 ? data.tags : data.genres,
  };
}

function toCandidate(game: GameDetails, tagsComplete: boolean): LocalGameCandidate {
  const { provider, externalId, title, releaseYear, platformIds, coverUrl, sourceUrl, tags } = game;
  return {
    provider,
    externalId,
    title,
    releaseYear,
    platformIds,
    coverUrl,
    sourceUrl,
    tags,
    tagsComplete,
  };
}
