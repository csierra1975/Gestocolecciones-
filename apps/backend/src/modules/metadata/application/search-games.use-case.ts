import type {
  ExternalServiceUnavailableError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import type { Result } from '../../../shared-kernel/domain/result.js';
import { GameQuery, type GameQueryInput } from '../domain/game-query.js';
import type { ChainSearchResult, MetadataProviderChain } from './metadata-provider-chain.js';

export type GameSearchResult = ChainSearchResult;

/** Busca juegos en los proveedores de metadatos (en cadena) para el alta asistida. */
export class SearchGames {
  constructor(private readonly providers: MetadataProviderChain) {}

  async execute(
    input: GameQueryInput,
  ): Promise<Result<GameSearchResult, ValidationError | ExternalServiceUnavailableError>> {
    const query = GameQuery.create(input);
    if (!query.ok) return query;
    return this.providers.search(query.value);
  }
}
