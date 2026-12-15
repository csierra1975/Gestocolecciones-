import {
  commentPageSchema,
  commentSchema,
  createCommentRequestSchema,
  likeCountSchema,
  likeStatusSchema,
  listCommentsQuerySchema,
} from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Social';
const target = ' (`kind`: `collections` o `items`)';

/** Contrato OpenAPI de comentarios y me gusta. */
export const SOCIAL_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/social/{kind}/{targetId}/comments',
    operationId: 'listComments',
    tag,
    summary: `Comentarios de una colección o un ítem públicos, sin cuenta${target}`,
    auth: 'none',
    query: listCommentsQuerySchema,
    responses: {
      200: { description: 'Comentarios', body: { name: 'CommentPage', schema: commentPageSchema } },
    },
    errors: [400, 404],
  },
  {
    method: 'post',
    path: '/social/{kind}/{targetId}/comments',
    operationId: 'createComment',
    tag,
    summary: `Comenta (Markdown limitado, saneado en el servidor; hace falta perfil)${target}`,
    auth: 'bearer',
    requestBody: { name: 'CreateCommentRequest', schema: createCommentRequestSchema },
    responses: {
      201: { description: 'Comentario creado', body: { name: 'Comment', schema: commentSchema } },
    },
    errors: [400, 401, 404, 409, 429],
  },
  {
    method: 'delete',
    path: '/social/comments/{commentId}',
    operationId: 'removeComment',
    tag,
    summary: 'Retira un comentario: su autora o quien modera',
    auth: 'bearer',
    responses: { 204: { description: 'Comentario retirado' } },
    errors: [401, 403, 404],
  },
  {
    method: 'get',
    path: '/social/{kind}/{targetId}/likes',
    operationId: 'getLikeCount',
    tag,
    summary: `Cuántos me gusta tiene una colección o un ítem públicos, sin cuenta${target}`,
    auth: 'none',
    responses: {
      200: { description: 'Total', body: { name: 'LikeCount', schema: likeCountSchema } },
    },
    errors: [404],
  },
  {
    method: 'get',
    path: '/social/{kind}/{targetId}/like',
    operationId: 'getLikeStatus',
    tag,
    summary: `Si la persona autenticada ya dio me gusta${target}`,
    auth: 'bearer',
    responses: {
      200: { description: 'Estado', body: { name: 'LikeStatus', schema: likeStatusSchema } },
    },
    errors: [401, 404],
  },
  {
    method: 'put',
    path: '/social/{kind}/{targetId}/like',
    operationId: 'likeTarget',
    tag,
    summary: `Da me gusta (idempotente)${target}`,
    auth: 'bearer',
    responses: { 204: { description: 'Me gusta guardado' } },
    errors: [401, 404, 429],
  },
  {
    method: 'delete',
    path: '/social/{kind}/{targetId}/like',
    operationId: 'unlikeTarget',
    tag,
    summary: `Quita el me gusta (idempotente)${target}`,
    auth: 'bearer',
    responses: { 204: { description: 'Me gusta quitado' } },
    errors: [401, 404],
  },
];
