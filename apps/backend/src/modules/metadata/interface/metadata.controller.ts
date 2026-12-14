import { Controller, Get, Header, Inject, Param, Query } from '@nestjs/common';
import {
  searchGamesQuerySchema,
  type GameDetails as GameDetailsDto,
  type GameSearchResult as GameSearchResultDto,
} from '@gestocolecciones/contracts';
import * as z from 'zod';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { RateLimit } from '../../../shared-kernel/interface/http/rate-limit.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { GetGameDetails } from '../application/get-game-details.use-case.js';
import { SearchGames } from '../application/search-games.use-case.js';

const searchQueryPipe = new ZodValidationPipe(searchGamesQuerySchema);
/** Segmento de ruta (proveedor o id externo): corto y sin caracteres especiales. */
export const pathSegmentPipe = new ZodValidationPipe(z.string().regex(/^[\w-]{1,40}$/));

/**
 * Metadatos de juegos de proveedores externos (alta asistida). Requiere sesión. Las
 * búsquedas tienen un límite propio porque consumen cuota del proveedor.
 */
@Controller('metadata')
export class MetadataController {
  constructor(
    @Inject(SearchGames) private readonly searchGames: SearchGames,
    @Inject(GetGameDetails) private readonly getGameDetails: GetGameDetails,
  ) {}

  @Get('search')
  @RateLimit({ name: 'metadata-search', limit: 30, windowSeconds: 60 })
  @Header('Cache-Control', 'private, max-age=300')
  async search(@Query() rawQuery: Record<string, unknown>): Promise<GameSearchResultDto> {
    const query = searchQueryPipe.transform(rawQuery);
    const result = unwrapOrThrow(
      await this.searchGames.execute({
        text: query.text,
        platformId: query.platform,
        limit: query.limit,
      }),
    );
    return {
      provider: result.provider,
      items: result.items.map((item) => ({ ...item, platformIds: [...item.platformIds] })),
    };
  }

  @Get('games/:provider/:externalId')
  @RateLimit({ name: 'metadata-details', limit: 60, windowSeconds: 60 })
  @Header('Cache-Control', 'private, max-age=3600')
  async details(
    @Param('provider', pathSegmentPipe) provider: string,
    @Param('externalId', pathSegmentPipe) externalId: string,
  ): Promise<GameDetailsDto> {
    const game = unwrapOrThrow(await this.getGameDetails.execute({ provider, externalId }));
    return {
      ...game,
      platformIds: [...game.platformIds],
      genres: [...game.genres],
      developers: [...game.developers],
      publishers: [...game.publishers],
    };
  }
}
