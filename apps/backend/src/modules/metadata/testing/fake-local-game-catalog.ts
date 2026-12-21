import type { LocalGameCatalog } from '../application/ports/local-game-catalog.js';
import type { GameCandidate, GameDetails } from '../domain/game-metadata.js';

/**
 * Catálogo local en memoria: busca por título exacto (sin mayúsculas) y por referencia.
 * `calls` permite comprobar que se consulta antes que al proveedor.
 */
export class FakeLocalGameCatalog implements LocalGameCatalog {
  readonly calls: string[] = [];

  constructor(public games: readonly GameDetails[] = []) {}

  search(title: string, platformId: string | null, limit: number): Promise<GameCandidate[]> {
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
