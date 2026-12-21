import { Logger } from '@nestjs/common';
import type { ZodType } from 'zod';
import { ExternalServiceUnavailableError } from '../../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../../shared-kernel/domain/result.js';
import type { MetadataProvider } from '../../application/ports/metadata-provider.js';
import type { PlatformMapping } from '../../application/ports/platform-mapping.js';
import type { GameCandidate, GameDetails } from '../../domain/game-metadata.js';
import type { GameQuery } from '../../domain/game-query.js';
import { uniqueTags } from '../../domain/game-tags.js';
import type { HttpFetch } from '../http/allowlisted-fetch.js';
import {
  rawgGameDetailsSchema,
  rawgSearchResponseSchema,
  type RawgGameDetails,
  type RawgSearchGame,
} from './rawg.schemas.js';

export const RAWG_PROVIDER_ID = 'rawg';
export const RAWG_API_URL = 'https://api.rawg.io/api';
export const RAWG_HOSTS = ['api.rawg.io'] as const;
export const RAWG_IMAGE_HOSTS = ['media.rawg.io'] as const;
const SITE_URL = 'https://rawg.io/games';
/** RAWG devuelve muchas etiquetas (algunas técnicas): se guardan las primeras. */
const MAX_TAGS = 15;

export interface RawgOptions {
  readonly apiKey: string;
  readonly timeoutMs: number;
}

/**
 * Adaptador de RAWG, respaldo de IGDB (ADR 006 y 028). Peticiones GET con la clave en la
 * query (así lo pide RAWG; nunca se registra la URL), respuestas validadas con Zod y
 * plataformas traducidas a ids internos. Las portadas se enlazan a su CDN, sin copiarlas.
 */
export class RawgMetadataProvider implements MetadataProvider {
  readonly id = RAWG_PROVIDER_ID;
  private readonly logger = new Logger('RawgMetadataProvider');

  constructor(
    private readonly http: HttpFetch,
    private readonly platforms: PlatformMapping,
    private readonly options: RawgOptions,
  ) {}

  async search(
    query: GameQuery,
  ): Promise<Result<readonly GameCandidate[], ExternalServiceUnavailableError>> {
    const params = new URLSearchParams({
      search: query.text,
      search_precise: 'true',
      page_size: String(query.providerLimit),
    });
    if (query.platformId) {
      const platform = await this.platforms.toExternal(this.id, query.platformId);
      // Sin equivalencia en RAWG no puede haber resultados para esa plataforma.
      if (platform === null) return ok([]);
      params.set('platforms', platform);
    }
    const found = await this.get('games', params, rawgSearchResponseSchema);
    if (!found.ok) return found;
    const games = found.value?.results ?? [];
    const firsts = games.slice(0, query.providerLimit);
    return ok(await Promise.all(firsts.map((g) => this.toCandidate(g))));
  }

  async getDetails(
    externalId: string,
  ): Promise<Result<GameDetails | null, ExternalServiceUnavailableError>> {
    // Los ids de RAWG son enteros: cualquier otra cosa no existe (y no llega a la URL).
    if (!/^\d{1,12}$/.test(externalId)) return ok(null);
    const found = await this.get(
      `games/${externalId}`,
      new URLSearchParams(),
      rawgGameDetailsSchema,
    );
    if (!found.ok) return found;
    return ok(found.value ? await this.toDetails(found.value) : null);
  }

  /** `null` si RAWG responde 404 (la obra no existe). */
  private async get<T>(
    path: string,
    params: URLSearchParams,
    schema: ZodType<T>,
  ): Promise<Result<T | null, ExternalServiceUnavailableError>> {
    params.set('key', this.options.apiKey);
    try {
      const response = await this.http(`${RAWG_API_URL}/${path}?${params.toString()}`, {
        method: 'GET',
        headers: { accept: 'application/json' },
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
      if (response.status === 404) return ok(null);
      if (!response.ok) {
        // Sin la URL: lleva la clave.
        this.logger.warn(`RAWG respondió ${String(response.status)}`);
        return err(new ExternalServiceUnavailableError(this.id));
      }
      const parsed = schema.safeParse(await response.json());
      if (!parsed.success) {
        this.logger.warn('Respuesta de RAWG inesperada');
        return err(new ExternalServiceUnavailableError(this.id));
      }
      return ok(parsed.data);
    } catch (error) {
      this.logger.warn(`RAWG no disponible: ${error instanceof Error ? error.name : 'error'}`);
      return err(new ExternalServiceUnavailableError(this.id));
    }
  }

  private async toCandidate(game: RawgSearchGame): Promise<GameCandidate> {
    const releaseDate = isoDate(game.released);
    return {
      provider: this.id,
      externalId: String(game.id),
      title: game.name,
      releaseYear: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
      platformIds: await this.platforms.toInternal(
        this.id,
        (game.platforms ?? []).map((entry) => String(entry.platform.id)),
      ),
      coverUrl: httpsUrl(game.background_image),
      sourceUrl: `${SITE_URL}/${game.slug}`,
      tags: uniqueTags([
        ...(game.genres ?? []).map((genre) => genre.name),
        ...(game.tags ?? [])
          .filter((tag) => (tag.language ?? 'eng') === 'eng')
          .slice(0, MAX_TAGS)
          .map((tag) => tag.name),
      ]),
    };
  }

  private async toDetails(game: RawgGameDetails): Promise<GameDetails> {
    const names = (list: readonly { name: string }[] | null | undefined) =>
      unique((list ?? []).map((item) => item.name));
    return {
      ...(await this.toCandidate(game)),
      summary: game.description_raw?.trim() || null,
      releaseDate: isoDate(game.released),
      genres: names(game.genres),
      developers: names(game.developers),
      publishers: names(game.publishers),
    };
  }
}

function isoDate(value: string | null | undefined): string | null {
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

function httpsUrl(value: string | null | undefined): string | null {
  return value?.startsWith('https://') && URL.canParse(value) ? value : null;
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}
