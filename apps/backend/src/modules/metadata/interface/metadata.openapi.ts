import {
  coverIdentificationSchema,
  voiceIdentificationSchema,
  gameDetailsSchema,
  gameSearchResultSchema,
  searchGamesQuerySchema,
  searchWorksQuerySchema,
  workDetailsSchema,
  workSearchResultSchema,
} from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Metadata';

/** Contrato OpenAPI de MetadataController y WorkMetadataController. */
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
  {
    method: 'post',
    path: '/metadata/cover-identifications',
    operationId: 'identifyGameFromCover',
    tag,
    summary:
      'Identifica un juego por la foto de su portada (OCR en el servidor); la foto no se guarda',
    auth: 'bearer',
    // El servidor también acepta image/jpeg, image/png e image/webp; el tipo real lo decide la
    // firma del fichero.
    binaryRequestBody: ['application/octet-stream'],
    responses: {
      200: {
        description: 'Títulos leídos, plataforma reconocida y juegos que encajan',
        body: { name: 'CoverIdentification', schema: coverIdentificationSchema },
      },
    },
    errors: [400, 401, 413, 429, 503],
  },
  {
    method: 'post',
    path: '/metadata/voice-identifications',
    operationId: 'identifyGameFromVoice',
    tag,
    summary:
      'Identifica un juego por lo que dice la persona (transcripción en el servidor); la grabación no se guarda',
    auth: 'bearer',
    // El servidor también acepta audio/webm, audio/ogg, audio/mp4, audio/mpeg y audio/wav; el
    // tipo real lo decide la firma del fichero.
    binaryRequestBody: ['application/octet-stream'],
    responses: {
      200: {
        description:
          'Transcripción, título y detalles entendidos (plataforma, año, edición, formato, estado) y juegos que encajan',
        body: { name: 'VoiceIdentification', schema: voiceIdentificationSchema },
      },
    },
    errors: [400, 401, 413, 429, 503],
  },
  {
    method: 'get',
    path: '/metadata/types/{typeId}/search',
    operationId: 'searchWorks',
    tag,
    summary:
      'Busca obras de un tipo de colección para el alta asistida: primero en el catálogo compartido y luego en su proveedor',
    auth: 'bearer',
    query: searchWorksQuerySchema,
    queryNote:
      '`filter` se puede repetir y lleva `clave:valor` con los filtros que declara el tipo en `work.searchFilters` (por ejemplo, `year:1982`).',
    responses: {
      200: {
        description: 'Candidatos, de dónde salen y proveedor que se cita',
        body: { name: 'WorkSearchResult', schema: workSearchResultSchema },
      },
    },
    errors: [400, 401, 404, 429, 503],
  },
  {
    method: 'get',
    path: '/metadata/types/{typeId}/works/{provider}/{externalId}',
    operationId: 'getWorkDetails',
    tag,
    summary: 'Ficha de una obra en un proveedor para precargar el alta',
    auth: 'bearer',
    responses: {
      200: {
        description: 'Ficha de la obra',
        body: { name: 'WorkDetails', schema: workDetailsSchema },
      },
    },
    errors: [400, 401, 404, 429, 503],
  },
];
