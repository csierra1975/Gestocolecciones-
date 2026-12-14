import {
  gameDetailsSchema,
  gameSearchResultSchema,
  searchGamesQuerySchema,
} from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Metadata';

/** Contrato OpenAPI de MetadataController. */
export const METADATA_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/metadata/search',
    operationId: 'searchGames',
    tag,
    summary: 'Busca juegos en el proveedor de metadatos (alta asistida)',
    auth: 'bearer',
    query: searchGamesQuerySchema,
    responses: {
      200: {
        description: 'Candidatos y proveedor que respondió (para la atribución)',
        body: { name: 'GameSearchResult', schema: gameSearchResultSchema },
      },
    },
    errors: [400, 401, 429, 503],
  },
  {
    method: 'get',
    path: '/metadata/games/{provider}/{externalId}',
    operationId: 'getGameDetails',
    tag,
    summary: 'Ficha de un juego en un proveedor para precargar el alta',
    auth: 'bearer',
    responses: {
      200: {
        description: 'Ficha del juego',
        body: { name: 'GameDetails', schema: gameDetailsSchema },
      },
    },
    errors: [400, 401, 404, 429, 503],
  },
];
