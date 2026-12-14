import type {
  ExternalServiceUnavailableError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { type Result, ok } from '../../../shared-kernel/domain/result.js';
import type { GameCandidate, MetadataProviderId } from '../domain/game-metadata.js';
import { GameQuery, type GameQueryInput } from '../domain/game-query.js';
import type { MetadataProvider } from './ports/metadata-provider.js';

export interface GameSearchResult {
  readonly provider: MetadataProviderId;
  readonly items: readonly GameCandidate[];
}

/** Busca juegos en el proveedor de metadatos para el alta asistida. */
export class SearchGames {
  constructor(private readonly provider: MetadataProvider) {}

  async execute(
    input: GameQueryInput,
  ): Promise<Result<GameSearchResult, ValidationError | ExternalServiceUnavailableError>> {
    const query = GameQuery.create(input);
    if (!query.ok) return query;
    const found = await this.provider.search(query.value);
    if (!found.ok) return found;
    return ok({ provider: this.provider.id, items: found.value });
  }
}
