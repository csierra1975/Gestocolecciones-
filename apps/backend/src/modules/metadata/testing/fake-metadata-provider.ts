import { ExternalServiceUnavailableError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { MetadataProvider } from '../application/ports/metadata-provider.js';
import type { GameCandidate, GameDetails } from '../domain/game-metadata.js';
import type { GameQuery } from '../domain/game-query.js';
import { GAME_FIXTURES } from './game.fixtures.js';

/**
 * Proveedor de metadatos en memoria para tests y e2e: busca por subcadena del título (sin
 * mayúsculas) y filtra por plataforma. `failing = true` simula que el servicio está caído.
 */
export class FakeMetadataProvider implements MetadataProvider {
  failing = false;
  /** Llamadas recibidas, para comprobar caché y límites en los decoradores. */
  readonly calls: string[] = [];

  constructor(
    private readonly games: readonly GameDetails[] = GAME_FIXTURES,
    readonly id = 'fake',
  ) {}

  search(
    query: GameQuery,
  ): Promise<Result<readonly GameCandidate[], ExternalServiceUnavailableError>> {
    this.calls.push(`search:${query.cacheKey}`);
    if (this.failing) return Promise.resolve(err(new ExternalServiceUnavailableError(this.id)));
    const text = query.text.toLowerCase();
    const found = this.games
      .filter((game) => game.title.toLowerCase().includes(text))
      .filter((game) => query.platformId === null || game.platformIds.includes(query.platformId))
      .slice(0, query.providerLimit)
      .map((game) => toCandidate({ ...game, provider: this.id }));
    return Promise.resolve(ok(found));
  }

  getDetails(
    externalId: string,
  ): Promise<Result<GameDetails | null, ExternalServiceUnavailableError>> {
    this.calls.push(`details:${externalId}`);
    if (this.failing) return Promise.resolve(err(new ExternalServiceUnavailableError(this.id)));
    const game = this.games.find((candidate) => candidate.externalId === externalId);
    return Promise.resolve(ok(game ? { ...game, provider: this.id } : null));
  }
}

function toCandidate(game: GameDetails): GameCandidate {
  const { provider, externalId, title, releaseYear, platformIds, coverUrl, sourceUrl, tags } = game;
  return { provider, externalId, title, releaseYear, platformIds, coverUrl, sourceUrl, tags };
}
