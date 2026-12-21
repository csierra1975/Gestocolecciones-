import type {
  ExternalServiceUnavailableError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { MetadataProviderId, GameCandidate } from '../domain/game-metadata.js';
import { GameQuery, type GameQueryInput } from '../domain/game-query.js';
import { filterByTags, hasAllTags } from '../domain/game-tags.js';
import type { MetadataProviderChain } from './metadata-provider-chain.js';
import type { LocalGameCandidate, LocalGameCatalog } from './ports/local-game-catalog.js';

export interface SearchGamesInput extends GameQueryInput {
  /** Saltarse el catálogo compartido e ir directamente a los proveedores. */
  readonly skipCatalog?: boolean | undefined;
}

export interface GameSearchResult {
  /** Proveedor del que salieron los datos: la interfaz lo cita (ADR 028). */
  readonly provider: MetadataProviderId;
  /** `catalog`: juegos que ya están en nuestro catálogo compartido; `provider`: IGDB o RAWG. */
  readonly source: 'catalog' | 'provider';
  readonly items: readonly GameCandidate[];
}

/**
 * Busca juegos para el alta asistida: primero en nuestro catálogo compartido (juegos que
 * alguien ya dio de alta) y, si ahí no hay nada, en los proveedores de metadatos (en cadena),
 * para no gastar su cuota en juegos que ya conocemos (ADR 069). La persona puede pedir que se
 * busque fuera si lo que tenemos no es lo que buscaba. Con etiquetas, solo quedan los juegos
 * que las tienen todas (ADR 073): se pide un margen de candidatos y se filtra después. Si el
 * catálogo tiene un juego del que aún no conoce todas las etiquetas y por eso no encaja, no se
 * descarta sin más: se pregunta a los proveedores, que sí las saben (ADR 080).
 */
export class SearchGames {
  constructor(
    private readonly providers: MetadataProviderChain,
    private readonly local: LocalGameCatalog | null = null,
  ) {}

  async execute(
    input: SearchGamesInput,
  ): Promise<Result<GameSearchResult, ValidationError | ExternalServiceUnavailableError>> {
    const query = GameQuery.create(input);
    if (!query.ok) return query;
    const { text, platformId, limit, tags, providerLimit } = query.value;

    let known: GameSearchResult | null = null;
    if (this.local && !input.skipCatalog) {
      const games = await this.local.search(text, platformId, providerLimit);
      known = fromCatalog(filterByTags(games, tags, limit));
      const undecided = games.some((game) => !game.tagsComplete && !hasAllTags(game.tags, tags));
      if (known && !undecided) return ok(known);
    }

    const found = await this.providers.search(query.value);
    // Si fuera no hay nada mejor, valen los del catálogo que sí encajan.
    if (known && (!found.ok || found.value.items.length === 0)) return ok(known);
    if (!found.ok) return found;
    return ok({ ...found.value, source: 'provider' });
  }
}

/** Una sola atribución por respuesta: los del mismo proveedor que el más parecido. */
function fromCatalog(games: readonly LocalGameCandidate[]): GameSearchResult | null {
  const first = games[0];
  if (!first) return null;
  const items = games.filter((game) => game.provider === first.provider);
  return { provider: first.provider, source: 'catalog', items };
}
