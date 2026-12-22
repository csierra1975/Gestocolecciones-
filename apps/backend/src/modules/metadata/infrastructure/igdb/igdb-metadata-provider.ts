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
  igdbDetailsResponseSchema,
  igdbSearchResponseSchema,
  type IgdbGameDetails,
  type IgdbSearchGame,
} from './igdb.schemas.js';
import type { TwitchAppToken } from './twitch-app-token.js';

export const IGDB_PROVIDER_ID = 'igdb';
export const IGDB_API_URL = 'https://api.igdb.com/v4';
export const IGDB_HOSTS = ['api.igdb.com', 'id.twitch.tv'] as const;
export const IGDB_IMAGE_HOSTS = ['images.igdb.com'] as const;
const IMAGE_URL = 'https://images.igdb.com/igdb/image/upload/t_cover_big';
const SITE_URL = 'https://www.igdb.com/games';

/** Grupos de etiquetas de IGDB, en el orden en que se muestran (de lo general a lo concreto). */
const TAG_FIELDS = ['genres', 'themes', 'game_modes', 'player_perspectives', 'keywords'] as const;
/** Las palabras clave pueden ser decenas: se guardan las primeras para no inflar la respuesta. */
const MAX_KEYWORDS = 15;

const SEARCH_FIELDS = [
  'name,slug,url,first_release_date,platforms,cover.image_id',
  ...TAG_FIELDS.map((field) => `${field}.name`),
].join(',');
const DETAILS_FIELDS = [
  SEARCH_FIELDS,
  'summary',
  'involved_companies.developer',
  'involved_companies.publisher',
  'involved_companies.company.name',
].join(',');

export interface IgdbOptions {
  readonly clientId: string;
  readonly timeoutMs: number;
}

/**
 * Adaptador de IGDB v4 (ADR 006 y 028). Consultas en Apicalypse por POST, respuestas
 * validadas con Zod y plataformas traducidas a ids internos. Cualquier fallo (red, timeout,
 * 4xx/5xx o respuesta inesperada) es ExternalServiceUnavailable; los límites, la caché y el
 * circuit breaker los ponen los decoradores.
 */
export class IgdbMetadataProvider implements MetadataProvider {
  readonly id = IGDB_PROVIDER_ID;
  private readonly logger = new Logger('IgdbMetadataProvider');

  constructor(
    private readonly http: HttpFetch,
    private readonly token: TwitchAppToken,
    private readonly platforms: PlatformMapping,
    private readonly options: IgdbOptions,
  ) {}

  async search(
    query: GameQuery,
  ): Promise<Result<readonly GameCandidate[], ExternalServiceUnavailableError>> {
    const filters = ['version_parent = null'];
    if (query.platformId) {
      const platform = await this.platforms.toExternal(this.id, query.platformId);
      // Sin equivalencia en IGDB no puede haber resultados para esa plataforma.
      if (platform === null) return ok([]);
      filters.push(`platforms = (${platform})`);
    }
    const body = [
      `search "${escapeApicalypse(query.text)}";`,
      `fields ${SEARCH_FIELDS};`,
      `where ${filters.join(' & ')};`,
      `limit ${String(query.providerLimit)};`,
    ].join(' ');
    const games = await this.post('games', body, igdbSearchResponseSchema);
    if (!games.ok) return games;
    const found = games.value.slice(0, query.providerLimit);
    return ok(await Promise.all(found.map((g) => this.toCandidate(g))));
  }

  async getDetails(
    externalId: string,
  ): Promise<Result<GameDetails | null, ExternalServiceUnavailableError>> {
    // Los ids de IGDB son enteros: cualquier otra cosa no existe (y no llega a la consulta).
    if (!/^\d{1,12}$/.test(externalId)) return ok(null);
    const body = `fields ${DETAILS_FIELDS}; where id = ${externalId}; limit 1;`;
    const games = await this.post('games', body, igdbDetailsResponseSchema);
    if (!games.ok) return games;
    const [game] = games.value;
    return ok(game ? await this.toDetails(game) : null);
  }

  private async post<T>(
    endpoint: string,
    body: string,
    schema: ZodType<T>,
  ): Promise<Result<T, ExternalServiceUnavailableError>> {
    try {
      let response = await this.send(endpoint, body);
      if (response.status === 401) {
        // Token caducado o revocado: se pide otro una vez.
        this.token.invalidate();
        response = await this.send(endpoint, body);
      }
      if (!response.ok) {
        this.logger.warn(`IGDB respondió ${String(response.status)} en /${endpoint}`);
        return err(new ExternalServiceUnavailableError(this.id));
      }
      const parsed = schema.safeParse(await response.json());
      if (!parsed.success) {
        this.logger.warn(`Respuesta de IGDB inesperada en /${endpoint}`);
        return err(new ExternalServiceUnavailableError(this.id));
      }
      return ok(parsed.data);
    } catch (error) {
      this.logger.warn(`IGDB no disponible: ${error instanceof Error ? error.name : 'error'}`);
      return err(new ExternalServiceUnavailableError(this.id));
    }
  }

  private async send(endpoint: string, body: string): Promise<Response> {
    return this.http(`${IGDB_API_URL}/${endpoint}`, {
      method: 'POST',
      headers: {
        'client-id': this.options.clientId,
        authorization: `Bearer ${await this.token.get()}`,
        accept: 'application/json',
        'content-type': 'text/plain',
      },
      body,
      signal: AbortSignal.timeout(this.options.timeoutMs),
    });
  }

  private async toCandidate(game: IgdbSearchGame): Promise<GameCandidate> {
    const releaseDate = toIsoDate(game.first_release_date);
    return {
      provider: this.id,
      externalId: String(game.id),
      title: game.name,
      releaseYear: releaseDate ? Number(releaseDate.slice(0, 4)) : null,
      platformIds: await this.platforms.toInternal(this.id, (game.platforms ?? []).map(String)),
      coverUrl: game.cover ? `${IMAGE_URL}/${game.cover.image_id}.jpg` : null,
      sourceUrl: sourceUrlOf(game),
      tags: tagsOf(game),
    };
  }

  private async toDetails(game: IgdbGameDetails): Promise<GameDetails> {
    const companies = game.involved_companies ?? [];
    const namesWhere = (role: 'developer' | 'publisher') =>
      unique(
        companies
          .filter((c) => c[role] === true)
          .flatMap((c) => (c.company ? [c.company.name] : [])),
      );
    return {
      ...(await this.toCandidate(game)),
      summary: game.summary?.trim() || null,
      releaseDate: toIsoDate(game.first_release_date),
      genres: unique((game.genres ?? []).map((genre) => genre.name)),
      developers: namesWhere('developer'),
      publishers: namesWhere('publisher'),
    };
  }
}

/** Escapa el texto del usuario dentro de las comillas de `search "..."`. */
export function escapeApicalypse(text: string): string {
  return text.replace(/["\\;]/g, (char) => (char === ';' ? ' ' : `\\${char}`));
}

/** Géneros, temas, modos, perspectivas y algunas palabras clave, sin repetir. */
function tagsOf(game: IgdbSearchGame): string[] {
  return uniqueTags(
    TAG_FIELDS.flatMap((field) => {
      const names = (game[field] ?? []).map((tag) => tag.name);
      return field === 'keywords' ? names.slice(0, MAX_KEYWORDS) : names;
    }),
  );
}

function sourceUrlOf(game: IgdbSearchGame): string {
  if (game.url?.startsWith('https://www.igdb.com/')) return game.url;
  return `${SITE_URL}/${game.slug ?? String(game.id)}`;
}

function toIsoDate(unixSeconds: number | undefined): string | null {
  if (unixSeconds === undefined) return null;
  const date = new Date(unixSeconds * 1000);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

function unique(values: readonly string[]): string[] {
  return [...new Set(values)];
}
