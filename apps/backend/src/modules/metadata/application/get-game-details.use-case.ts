import {
  NotFoundError,
  type ExternalServiceUnavailableError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { GameDetails } from '../domain/game-metadata.js';
import type { MetadataProviderChain } from './metadata-provider-chain.js';
import type { LocalGameCatalog } from './ports/local-game-catalog.js';

export interface GetGameDetailsInput {
  readonly provider: string;
  readonly externalId: string;
}

/**
 * Ficha de un juego en un proveedor, para precargar el formulario del alta asistida. Si el
 * juego ya está en nuestro catálogo compartido (alguien lo dio de alta antes), sale de ahí sin
 * llamar al proveedor; el refresco periódico mantiene esas fichas al día (ADR 065).
 */
export class GetGameDetails {
  constructor(
    private readonly providers: MetadataProviderChain,
    private readonly local: LocalGameCatalog | null = null,
  ) {}

  async execute(
    input: GetGameDetailsInput,
  ): Promise<Result<GameDetails, NotFoundError | ExternalServiceUnavailableError>> {
    const known = await this.local?.details(input.provider, input.externalId);
    if (known) return ok(known);
    const provider = this.providers.provider(input.provider);
    if (!provider) return err(new NotFoundError('game_not_found'));
    const found = await provider.getDetails(input.externalId);
    if (!found.ok) return found;
    return found.value ? ok(found.value) : err(new NotFoundError('game_not_found'));
  }
}
