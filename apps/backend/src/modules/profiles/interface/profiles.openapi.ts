import {
  followStatusSchema,
  listFollowsQuerySchema,
  profileSchema,
  profileSummaryPageSchema,
  publicProfileSchema,
  updateProfileSchema,
} from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Profiles';
const profile = { name: 'Profile', schema: profileSchema };
const followPage = { name: 'ProfileSummaryPage', schema: profileSummaryPageSchema };

/** Contrato OpenAPI de los perfiles. */
export const PROFILES_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/me/profile',
    operationId: 'getMyProfile',
    tag,
    summary: 'Perfil público propio (404 si aún no se ha creado)',
    auth: 'bearer',
    responses: { 200: { description: 'Perfil', body: profile } },
    errors: [401, 404],
  },
  {
    method: 'put',
    path: '/me/profile',
    operationId: 'saveMyProfile',
    tag,
    summary: 'Crea o edita el perfil público propio; el alias es único',
    auth: 'bearer',
    requestBody: { name: 'UpdateProfileRequest', schema: updateProfileSchema },
    responses: { 200: { description: 'Perfil guardado', body: profile } },
    errors: [400, 401, 409],
  },
  {
    method: 'get',
    path: '/profiles/{handle}',
    operationId: 'getPublicProfile',
    tag,
    summary: 'Perfil público de un coleccionista por su alias (sin cuenta)',
    auth: 'none',
    responses: {
      200: {
        description: 'Perfil público',
        body: { name: 'PublicProfile', schema: publicProfileSchema },
      },
    },
    errors: [404],
  },

  {
    method: 'get',
    path: '/profiles/{handle}/follow',
    operationId: 'getFollowStatus',
    tag,
    summary: 'Si la persona autenticada sigue a este coleccionista',
    auth: 'bearer',
    responses: {
      200: { description: 'Estado', body: { name: 'FollowStatus', schema: followStatusSchema } },
    },
    errors: [401, 404],
  },
  {
    method: 'put',
    path: '/profiles/{handle}/follow',
    operationId: 'followProfile',
    tag,
    summary: 'Seguir a un coleccionista (idempotente; hace falta perfil propio)',
    auth: 'bearer',
    responses: { 204: { description: 'Siguiendo' } },
    errors: [400, 401, 403, 404, 409],
  },
  {
    method: 'delete',
    path: '/profiles/{handle}/follow',
    operationId: 'unfollowProfile',
    tag,
    summary: 'Dejar de seguir a un coleccionista (idempotente)',
    auth: 'bearer',
    responses: { 204: { description: 'Ya no le sigue' } },
    errors: [401, 404],
  },
  {
    method: 'get',
    path: '/profiles/{handle}/followers',
    operationId: 'listFollowers',
    tag,
    summary: 'Quién sigue a un coleccionista (sin cuenta)',
    auth: 'none',
    query: listFollowsQuerySchema,
    responses: { 200: { description: 'Seguidores', body: followPage } },
    errors: [400, 404],
  },
  {
    method: 'get',
    path: '/profiles/{handle}/following',
    operationId: 'listFollowing',
    tag,
    summary: 'A quién sigue un coleccionista (sin cuenta)',
    auth: 'none',
    query: listFollowsQuerySchema,
    responses: { 200: { description: 'Seguidos', body: followPage } },
    errors: [400, 404],
  },
];
