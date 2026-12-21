import type {
  LocalGameCandidate,
  LocalGameCatalog,
} from '../application/ports/local-game-catalog.js';
import type { GameDetails } from '../domain/game-metadata.js';

/**
 * Catálogo local en memoria: busca por título exacto (sin mayúsculas) y por referencia.
 * `calls` permite comprobar que se consulta antes que al proveedor.
 */
export class FakeLocalGameCatalog implements LocalGameCatalog {
  readonly calls: string[] = [];
  /** Ids de los juegos con la ficha antigua, de la que solo se conocen los géneros. */
  readonly untagged = new Set<string>();

  constructor(public games: readonly GameDetails[] = []) {}

  search(title: string, platformId: string | null, limit: number): Promise<LocalGameCandidate[]> {
    this.calls.push(`search:${title}`);
    const found = this.games
      .filter((game) => game.title.toLowerCase() === title.toLowerCase())
      .filter((game) => platformId === null || game.platformIds.includes(platformId))
      .slice(0, limit)
      .map(
        ({
          provider,
          externalId,
          title: t,
          releaseYear,
          platformIds,
          coverUrl,
          sourceUrl,
          tags,
        }) => ({
          provider,
          externalId,
          title: t,
          releaseYear,
          platformIds,
          coverUrl,
          sourceUrl,
          tags,
          tagsComplete: !this.untagged.has(externalId),
        }),
      );
    return Promise.resolve(found);
  }

  details(provider: string, externalId: string): Promise<GameDetails | null> {
    this.calls.push(`details:${provider}:${externalId}`);
    const game = this.games.find((g) => g.provider === provider && g.externalId === externalId);
    return Promise.resolve(game ?? null);
  }
}
