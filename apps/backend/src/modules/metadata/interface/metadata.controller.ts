import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  searchGamesQuerySchema,
  searchMoviesQuerySchema,
  type MovieDetails as MovieDetailsDto,
  type MovieSearchResult as MovieSearchResultDto,
  type CoverIdentification as CoverIdentificationDto,
  type GameCandidate as GameCandidateDto,
  type VoiceIdentification as VoiceIdentificationDto,
  type GameDetails as GameDetailsDto,
  type GameSearchResult as GameSearchResultDto,
} from '@gestocolecciones/contracts';
import * as z from 'zod';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { RateLimit } from '../../../shared-kernel/interface/http/rate-limit.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { GetGameDetails } from '../application/get-game-details.use-case.js';
import { IdentifyGameFromCover } from '../application/identify-game-from-cover.use-case.js';
import { IdentifyGameFromVoice } from '../application/identify-game-from-voice.use-case.js';
import { GetMovieDetails } from '../application/get-movie-details.use-case.js';
import { SearchGames } from '../application/search-games.use-case.js';
import { SearchMovies } from '../application/search-movies.use-case.js';
import type { GameCandidate } from '../domain/game-metadata.js';

const searchQueryPipe = new ZodValidationPipe(searchGamesQuerySchema);
const movieQueryPipe = new ZodValidationPipe(searchMoviesQuerySchema);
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
    @Inject(IdentifyGameFromCover) private readonly identifyCover: IdentifyGameFromCover,
    @Inject(IdentifyGameFromVoice) private readonly identifyVoice: IdentifyGameFromVoice,
    @Inject(SearchMovies) private readonly searchMovies: SearchMovies,
    @Inject(GetMovieDetails) private readonly getMovieDetails: GetMovieDetails,
  ) {}

  /** Películas para el alta asistida: primero el catálogo compartido y luego TMDB (ADR 070). */
  @Get('movies/search')
  @RateLimit({ name: 'metadata-search', limit: 30, windowSeconds: 60 })
  @Header('Cache-Control', 'private, max-age=300')
  async searchMovie(@Query() rawQuery: Record<string, unknown>): Promise<MovieSearchResultDto> {
    const query = movieQueryPipe.transform(rawQuery);
    const result = unwrapOrThrow(
      await this.searchMovies.execute({
        text: query.text,
        year: query.year,
        limit: query.limit,
        skipCatalog: query.skipCatalog,
      }),
    );
    return { provider: result.provider, source: result.source, items: [...result.items] };
  }

  @Get('movies/:provider/:externalId')
  @RateLimit({ name: 'metadata-details', limit: 60, windowSeconds: 60 })
  @Header('Cache-Control', 'private, max-age=3600')
  async movieDetails(
    @Param('provider', pathSegmentPipe) provider: string,
    @Param('externalId', pathSegmentPipe) externalId: string,
  ): Promise<MovieDetailsDto> {
    const movie = unwrapOrThrow(await this.getMovieDetails.execute({ provider, externalId }));
    return {
      ...movie,
      genres: [...movie.genres],
      directors: [...movie.directors],
      cast: [...movie.cast],
    };
  }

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
        skipCatalog: query.skipCatalog,
        tags: query.tags,
      }),
    );
    return {
      provider: result.provider,
      source: result.source,
      items: result.items.map(candidateDto),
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
      ...candidateDto(game),
      genres: [...game.genres],
      developers: [...game.developers],
      publishers: [...game.publishers],
    };
  }

  /**
   * Identifica un juego por la foto de su portada (ADR 065). El cuerpo es la imagen tal cual
   * (JPEG, PNG o WebP, ya reducida en el dispositivo); no se guarda. Además del cupo diario
   * por persona, un límite por minuto frena las ráfagas.
   */
  @Post('cover-identifications')
  @HttpCode(200)
  @RateLimit({ name: 'metadata-cover', limit: 6, windowSeconds: 60 })
  @Header('Cache-Control', 'no-store')
  async identifyFromCover(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
  ): Promise<CoverIdentificationDto> {
    const result = unwrapOrThrow(
      await this.identifyCover.execute({
        userId: user.userId,
        // Con otro Content-Type el cuerpo no llega como bytes: se trata como vacío (sin firma).
        image: Buffer.isBuffer(body) ? new Uint8Array(body) : new Uint8Array(),
      }),
    );
    return {
      titles: [...result.titles],
      query: result.query,
      platformId: result.platformId,
      provider: result.provider,
      source: result.source,
      items: result.items.map(candidateDto),
    };
  }

  /**
   * Identifica un juego por lo que la persona dice (ADR 072). El cuerpo es la grabación tal
   * cual (WebM, Ogg, MP4, MP3 o WAV; como mucho 30 s); no se guarda. Además del cupo diario
   * por persona, un límite por minuto frena las ráfagas.
   */
  @Post('voice-identifications')
  @HttpCode(200)
  @RateLimit({ name: 'metadata-voice', limit: 6, windowSeconds: 60 })
  @Header('Cache-Control', 'no-store')
  async identifyFromVoice(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: unknown,
  ): Promise<VoiceIdentificationDto> {
    const result = unwrapOrThrow(
      await this.identifyVoice.execute({
        userId: user.userId,
        // Con otro Content-Type el cuerpo no llega como bytes: se trata como vacío (sin firma).
        audio: Buffer.isBuffer(body) ? new Uint8Array(body) : new Uint8Array(),
      }),
    );
    return {
      ...result,
      copy: { ...result.copy },
      items: result.items.map(candidateDto),
    };
  }
}

function candidateDto(game: GameCandidate): GameCandidateDto {
  return { ...game, platformIds: [...game.platformIds], tags: [...game.tags] };
}
