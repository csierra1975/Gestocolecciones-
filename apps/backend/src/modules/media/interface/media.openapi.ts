import { photoListSchema, photoSchema, tagPhotoRequestSchema } from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Photos';
const base = '/collections/{collectionId}/items/{itemId}/photos';

/** Contrato OpenAPI de PhotosController y MediaFilesController. */
export const MEDIA_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: base,
    operationId: 'listItemPhotos',
    tag,
    summary: 'Fotos de un ítem propio, con URLs firmadas de corta duración',
    auth: 'bearer',
    responses: {
      200: { description: 'Fotos del ítem', body: { name: 'PhotoList', schema: photoListSchema } },
    },
    errors: [401, 404],
  },
  {
    method: 'post',
    path: base,
    operationId: 'uploadItemPhoto',
    tag,
    summary: 'Sube una foto (JPEG, PNG o WebP, máximo 5 MB); se guarda reprocesada sin EXIF',
    auth: 'bearer',
    // El servidor también acepta image/jpeg, image/png e image/webp; el tipo real lo decide la
    // firma del fichero.
    binaryRequestBody: ['application/octet-stream'],
    responses: {
      201: { description: 'Foto guardada', body: { name: 'Photo', schema: photoSchema } },
    },
    errors: [400, 401, 404, 409, 413],
  },
  {
    method: 'patch',
    path: `${base}/{photoId}`,
    operationId: 'tagItemPhoto',
    tag,
    summary:
      'Marca qué componente enseña una foto y qué defectos se ven en ella (sustituye lo anterior)',
    auth: 'bearer',
    requestBody: { name: 'TagPhotoRequest', schema: tagPhotoRequestSchema },
    responses: {
      200: { description: 'Foto marcada', body: { name: 'Photo', schema: photoSchema } },
    },
    errors: [400, 401, 404],
  },
  {
    method: 'delete',
    path: `${base}/{photoId}`,
    operationId: 'deleteItemPhoto',
    tag,
    summary: 'Borra una foto de un ítem propio',
    auth: 'bearer',
    responses: { 204: { description: 'Foto borrada' } },
    errors: [401, 404],
  },
  {
    method: 'get',
    path: '/media/{key}',
    operationId: 'readMediaFile',
    tag,
    summary: 'Lee una foto del almacenamiento local con una URL firmada',
    queryNote:
      'Solo con MEDIA_STORAGE=local. Los parámetros `expires` y `signature` los pone la API en la URL de cada foto; una firma mala o caducada da 404.',
    auth: 'none',
    responses: { 200: { description: 'La imagen', binaryContentType: 'image/webp' } },
    errors: [404],
  },
];
