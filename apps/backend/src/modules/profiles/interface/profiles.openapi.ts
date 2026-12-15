import {
  profileSchema,
  publicProfileSchema,
  updateProfileSchema,
} from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Profiles';
const profile = { name: 'Profile', schema: profileSchema };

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
];
