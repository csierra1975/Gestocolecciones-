import {
  NotFoundError,
  type ExternalServiceUnavailableError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { GameDetails } from '../domain/game-metadata.js';
import type { MetadataProvider } from './ports/metadata-provider.js';

export interface GetGameDetailsInput {
  readonly provider: string;
  readonly externalId: string;
}

/** Ficha de un juego en un proveedor, para precargar el formulario del alta asistida. */
export class GetGameDetails {
  constructor(private readonly provider: MetadataProvider) {}

  async execute(
    input: GetGameDetailsInput,
  ): Promise<Result<GameDetails, NotFoundError | ExternalServiceUnavailableError>> {
    if (input.provider !== this.provider.id) return err(new NotFoundError('game_not_found'));
    const found = await this.provider.getDetails(input.externalId);
    if (!found.ok) return found;
    return found.value ? ok(found.value) : err(new NotFoundError('game_not_found'));
  }
}
