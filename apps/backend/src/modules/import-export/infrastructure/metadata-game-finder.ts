import { IMPORT_MAX_CANDIDATES } from '@gestocolecciones/contracts';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { SearchGames } from '../../metadata/index.js';
import type { FoundGame, GameFinder } from '../application/ports/game-finder.js';

/** Búsqueda de juegos con la cadena de proveedores de metadatos (IGDB y RAWG de respaldo). */
export class MetadataGameFinder implements GameFinder {
  constructor(private readonly searchGames: SearchGames) {}

  async search(
    title: string,
    platformId: string | null,
  ): Promise<Result<readonly FoundGame[], 'unavailable'>> {
    const found = await this.searchGames.execute({
      text: title.slice(0, 100),
      ...(platformId ? { platformId } : {}),
      limit: IMPORT_MAX_CANDIDATES * 2,
    });
    if (!found.ok) {
      // Un título demasiado corto o largo no es un fallo del servicio: no hay candidatos.
      return found.error.kind === 'validation' ? ok([]) : err('unavailable');
    }
    return ok(
      found.value.items.map((game) => ({
        provider: game.provider,
        externalId: game.externalId,
        title: game.title,
        releaseYear: game.releaseYear,
        platformIds: game.platformIds,
        coverUrl: game.coverUrl,
      })),
    );
  }
}
