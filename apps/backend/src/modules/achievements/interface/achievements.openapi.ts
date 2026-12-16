import {
  achievementVisibilityRequestSchema,
  myAchievementListSchema,
  myAchievementSchema,
  publicAchievementListSchema,
} from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Achievements';

/** Contrato OpenAPI de los logros e insignias. */
export const ACHIEVEMENTS_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/me/achievements',
    operationId: 'listMyAchievements',
    tag,
    summary: 'Todos los logros, conseguidos (con fecha) o pendientes; antes se ponen al día',
    auth: 'bearer',
    responses: {
      200: {
        description: 'Logros',
        body: { name: 'MyAchievementList', schema: myAchievementListSchema },
      },
    },
    errors: [401],
  },
  {
    method: 'put',
    path: '/me/achievements/{code}',
    operationId: 'setAchievementVisibility',
    tag,
    summary: 'Enseña u oculta un logro conseguido en mi perfil público',
    auth: 'bearer',
    requestBody: {
      name: 'AchievementVisibilityRequest',
      schema: achievementVisibilityRequestSchema,
    },
    responses: {
      200: { description: 'Logro', body: { name: 'MyAchievement', schema: myAchievementSchema } },
    },
    errors: [400, 401, 404],
  },
  {
    method: 'get',
    path: '/profiles/{handle}/achievements',
    operationId: 'listPublicAchievements',
    tag,
    summary: 'Los logros que una persona enseña en su perfil público',
    auth: 'none',
    responses: {
      200: {
        description: 'Logros públicos',
        body: { name: 'PublicAchievementList', schema: publicAchievementListSchema },
      },
    },
    errors: [404],
  },
];
