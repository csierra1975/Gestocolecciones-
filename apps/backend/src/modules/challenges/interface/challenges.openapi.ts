import {
  challengeDetailSchema,
  challengeListSchema,
  challengeSummarySchema,
  createChallengeRequestSchema,
  enterChallengeRequestSchema,
  myChallengeParticipationSchema,
  voteChallengeRequestSchema,
} from '@gestocolecciones/contracts';
import * as z from 'zod';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Challenges';
const entryCreatedSchema = z.object({ id: z.uuid() });

/** Contrato OpenAPI de los retos y eventos. */
export const CHALLENGES_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/challenges',
    operationId: 'listChallenges',
    tag,
    summary: 'Los retos, del más reciente al más antiguo, con su fase',
    auth: 'none',
    responses: {
      200: { description: 'Retos', body: { name: 'ChallengeList', schema: challengeListSchema } },
    },
    errors: [],
  },
  {
    method: 'post',
    path: '/challenges',
    operationId: 'createChallenge',
    tag,
    summary: 'Crea un reto con su tema y las fechas de cada fase (moderación)',
    auth: 'bearer',
    requestBody: { name: 'CreateChallengeRequest', schema: createChallengeRequestSchema },
    responses: {
      201: {
        description: 'Reto creado',
        body: { name: 'ChallengeSummary', schema: challengeSummarySchema },
      },
    },
    errors: [400, 401, 403],
  },
  {
    method: 'get',
    path: '/challenges/{id}',
    operationId: 'getChallenge',
    tag,
    summary: 'Un reto con sus inscripciones públicas; los votos y ganadoras, al cerrar',
    auth: 'none',
    responses: {
      200: {
        description: 'Reto',
        body: { name: 'ChallengeDetail', schema: challengeDetailSchema },
      },
    },
    errors: [404],
  },
  {
    method: 'get',
    path: '/challenges/{id}/me',
    operationId: 'getMyChallengeParticipation',
    tag,
    summary: 'Mi inscripción y mi voto en un reto',
    auth: 'bearer',
    responses: {
      200: {
        description: 'Participación',
        body: { name: 'MyChallengeParticipation', schema: myChallengeParticipationSchema },
      },
    },
    errors: [401, 404],
  },
  {
    method: 'post',
    path: '/challenges/{id}/entries',
    operationId: 'enterChallenge',
    tag,
    summary: 'Inscribe una colección o un ítem propios y públicos (una vez por reto)',
    auth: 'bearer',
    requestBody: { name: 'EnterChallengeRequest', schema: enterChallengeRequestSchema },
    responses: {
      201: {
        description: 'Inscrito',
        body: { name: 'ChallengeEntryCreated', schema: entryCreatedSchema },
      },
    },
    errors: [400, 401, 404, 409],
  },
  {
    method: 'post',
    path: '/challenges/{id}/votes',
    operationId: 'voteInChallenge',
    tag,
    summary: 'Vota una inscripción ajena durante la votación (un voto por reto)',
    auth: 'bearer',
    requestBody: { name: 'VoteChallengeRequest', schema: voteChallengeRequestSchema },
    responses: { 204: { description: 'Voto guardado' } },
    errors: [400, 401, 403, 404, 409],
  },
];
