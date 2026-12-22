import {
  WorkProviderRegistry,
  type WorkProviderRegistration,
} from '../../application/work-provider-registry.js';
import type { GameCandidate, GameDetails } from '../../domain/game-metadata.js';
import type { GameQuery } from '../../domain/game-query.js';
import type { ProviderWork, ProviderWorkDetails } from '../../domain/work-metadata.js';
import type { WorkQuery } from '../../domain/work-query.js';
import {
  IGDB_HOSTS,
  IGDB_IMAGE_HOSTS,
  IGDB_PROVIDER_ID,
  IgdbMetadataProvider,
} from '../igdb/igdb-metadata-provider.js';
import { TwitchAppToken } from '../igdb/twitch-app-token.js';
import {
  OPEN_LIBRARY_HOSTS,
  OPEN_LIBRARY_IMAGE_HOSTS,
  OPEN_LIBRARY_PROVIDER_ID,
  OpenLibraryBookProvider,
} from '../open-library/open-library-book-provider.js';
import {
  RAWG_HOSTS,
  RAWG_IMAGE_HOSTS,
  RAWG_PROVIDER_ID,
  RawgMetadataProvider,
} from '../rawg/rawg-metadata-provider.js';
import {
  SCRYFALL_HOSTS,
  SCRYFALL_IMAGE_HOSTS,
  SCRYFALL_PROVIDER_ID,
  ScryfallCardProvider,
} from '../scryfall/scryfall-card-provider.js';
import {
  TCGDEX_HOSTS,
  TCGDEX_IMAGE_HOSTS,
  TCGDEX_PROVIDER_ID,
  TcgdexCardProvider,
} from '../tcgdex/tcgdex-card-provider.js';
import { UnconfiguredMetadataProvider } from '../resilience/unconfigured-metadata-provider.js';
import {
  TMDB_HOSTS,
  TMDB_IMAGE_HOSTS,
  TMDB_PROVIDER_ID,
  TmdbMovieProvider,
} from '../tmdb/tmdb-movie-provider.js';
import {
  mountProvider,
  type MountDeps,
  type ProviderDescriptor,
  type WorkProviderDescriptor,
} from './provider-descriptor.js';

const MONTH_MS = 30 * 24 * 60 * 60 * 1000;

/** Nombre genérico: el contacto de quien despliega, si quiere darlo, va aparte. */
const BOOKS_APP_NAME = 'collection-manager/1.0';

export const GAMES_TYPE_ID = 'videogames';

/**
 * Proveedores de juegos, en orden de consulta: IGDB y, de respaldo, RAWG (ADR 006). Tienen su
 * propio contrato (plataformas y etiquetas), pero se declaran y se montan como los demás.
 */
export const GAME_PROVIDERS: readonly ProviderDescriptor<GameQuery, GameCandidate, GameDetails>[] =
  [
    {
      id: IGDB_PROVIDER_ID,
      typeId: GAMES_TYPE_ID,
      apiHosts: IGDB_HOSTS,
      imageHosts: IGDB_IMAGE_HOSTS,
      limits: () => ({ limit: 4, windowMs: 1_000, maxConcurrent: 8, maxWaitMs: 2_000 }),
      create: ({ config, http, timeoutMs, clock, platforms }) => {
        const { IGDB_CLIENT_ID: clientId, IGDB_CLIENT_SECRET: clientSecret } = config;
        if (!clientId || !clientSecret) return null;
        const token = new TwitchAppToken(clientId, clientSecret, http, clock, timeoutMs);
        return new IgdbMetadataProvider(http, token, platforms, { clientId, timeoutMs });
      },
    },
    {
      id: RAWG_PROVIDER_ID,
      typeId: GAMES_TYPE_ID,
      apiHosts: RAWG_HOSTS,
      imageHosts: RAWG_IMAGE_HOSTS,
      // Presupuesto mensual, sin esperas: agotado, la cadena lo trata como caído.
      limits: (config) => ({
        limit: config.RAWG_MONTHLY_BUDGET,
        windowMs: MONTH_MS,
        maxConcurrent: 4,
        maxWaitMs: 0,
      }),
      create: ({ config, http, timeoutMs, platforms }) =>
        config.RAWG_API_KEY
          ? new RawgMetadataProvider(http, platforms, { apiKey: config.RAWG_API_KEY, timeoutMs })
          : null,
    },
  ];

/**
 * Proveedores de los tipos con el contrato común de obra (ADR 084), por orden de preferencia
 * dentro de cada tipo. Un proveedor nuevo se añade aquí.
 */
export const WORK_PROVIDERS: readonly WorkProviderDescriptor[] = [
  {
    id: TMDB_PROVIDER_ID,
    typeId: 'movies',
    apiHosts: TMDB_HOSTS,
    imageHosts: TMDB_IMAGE_HOSTS,
    // TMDB admite unas 40 peticiones por segundo; nos quedamos en la mitad (ADR 070).
    limits: () => ({ limit: 20, windowMs: 1_000, maxConcurrent: 8, maxWaitMs: 2_000 }),
    // Antes del contrato común se guardaba con otra forma bajo `tmdb:`.
    cacheNamespace: 'work:tmdb',
    create: ({ config, http, timeoutMs }) =>
      config.TMDB_API_TOKEN
        ? new TmdbMovieProvider(http, {
            accessToken: config.TMDB_API_TOKEN,
            language: config.TMDB_LANGUAGE,
            timeoutMs,
          })
        : null,
  },
  {
    id: TCGDEX_PROVIDER_ID,
    typeId: 'pokemon_cards',
    apiHosts: TCGDEX_HOSTS,
    imageHosts: TCGDEX_IMAGE_HOSTS,
    // No publica un límite: pide moderación y caché.
    limits: () => ({ limit: 4, windowMs: 1_000, maxConcurrent: 4, maxWaitMs: 3_000 }),
    create: ({ config, http, timeoutMs }) =>
      config.CARDS_SEARCH_ENABLED
        ? new TcgdexCardProvider(http, { language: config.CARDS_LANGUAGE, timeoutMs })
        : null,
  },
  {
    id: SCRYFALL_PROVIDER_ID,
    typeId: 'magic_cards',
    apiHosts: SCRYFALL_HOSTS,
    imageHosts: SCRYFALL_IMAGE_HOSTS,
    // Dos búsquedas por segundo como mucho; todas nuestras peticiones lo son.
    limits: () => ({ limit: 2, windowMs: 1_000, maxConcurrent: 2, maxWaitMs: 3_000 }),
    // Pide guardar las respuestas al menos un día.
    searchCacheSeconds: 24 * 3600,
    create: ({ config, http, timeoutMs }) =>
      config.CARDS_SEARCH_ENABLED
        ? new ScryfallCardProvider(http, {
            language: config.CARDS_LANGUAGE,
            userAgent: config.CARDS_USER_AGENT,
            timeoutMs,
          })
        : null,
  },
  {
    id: OPEN_LIBRARY_PROVIDER_ID,
    typeId: 'books',
    apiHosts: OPEN_LIBRARY_HOSTS,
    imageHosts: OPEN_LIBRARY_IMAGE_HOSTS,
    // Una petición por segundo, o tres si se da un contacto. Traer una ficha puede costar dos.
    limits: ({ BOOKS_CONTACT }) => ({
      limit: BOOKS_CONTACT ? 3 : 1,
      windowMs: 2_000,
      maxConcurrent: 2,
      maxWaitMs: 4_000,
    }),
    searchCacheSeconds: 24 * 3600,
    create: ({ config, http, timeoutMs }) =>
      config.BOOKS_SEARCH_ENABLED
        ? new OpenLibraryBookProvider(http, {
            language: config.BOOKS_LANGUAGE,
            userAgent: config.BOOKS_CONTACT
              ? `${BOOKS_APP_NAME} (${config.BOOKS_CONTACT})`
              : BOOKS_APP_NAME,
            timeoutMs,
          })
        : null,
  },
];

/** Ids de todos los proveedores que conoce la aplicación, estén configurados o no. */
export const PROVIDER_IDS: ReadonlySet<string> = new Set(
  [...GAME_PROVIDERS, ...WORK_PROVIDERS].map(({ id }) => id),
);

/** Monta los proveedores configurados de cada tipo; sin ninguno, el tipo solo tiene alta manual. */
export function createWorkProviderRegistry(
  descriptors: readonly WorkProviderDescriptor[],
  deps: MountDeps,
): WorkProviderRegistry {
  const typeIds = [...new Set(descriptors.map(({ typeId }) => typeId))];
  return new WorkProviderRegistry(
    typeIds.map((typeId): WorkProviderRegistration => {
      const providers = descriptors
        .filter((descriptor) => descriptor.typeId === typeId)
        .flatMap((descriptor) => mountProvider(descriptor, deps) ?? []);
      return {
        typeId,
        providers:
          providers.length > 0
            ? providers
            : [new UnconfiguredMetadataProvider<WorkQuery, ProviderWork, ProviderWorkDetails>()],
      };
    }),
  );
}
