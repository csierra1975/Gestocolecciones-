import {
  conversationPageSchema,
  listConversationsQuerySchema,
  listMessagesQuerySchema,
  messagePageSchema,
  messageSchema,
  sendMessageRequestSchema,
  startConversationRequestSchema,
  startConversationResponseSchema,
} from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Messaging';

/** Contrato OpenAPI de los mensajes privados. */
export const MESSAGING_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/me/conversations',
    operationId: 'listConversations',
    tag,
    summary: 'Mis conversaciones, la más reciente primero, con cuántas tienen algo sin leer',
    auth: 'bearer',
    query: listConversationsQuerySchema,
    responses: {
      200: {
        description: 'Conversaciones',
        body: { name: 'ConversationPage', schema: conversationPageSchema },
      },
    },
    errors: [400, 401],
  },
  {
    method: 'post',
    path: '/me/conversations',
    operationId: 'startConversation',
    tag,
    summary:
      'Escribe a otra persona por su alias: abre la conversación o reutiliza la que hay (hace falta perfil)',
    auth: 'bearer',
    requestBody: { name: 'StartConversationRequest', schema: startConversationRequestSchema },
    responses: {
      201: {
        description: 'Conversación y mensaje enviado',
        body: { name: 'StartConversationResponse', schema: startConversationResponseSchema },
      },
    },
    errors: [400, 401, 403, 404, 409, 429],
  },
  {
    method: 'get',
    path: '/me/conversations/{id}/messages',
    operationId: 'listMessages',
    tag,
    summary: 'Mensajes de una conversación propia, el más reciente primero',
    auth: 'bearer',
    query: listMessagesQuerySchema,
    responses: {
      200: { description: 'Mensajes', body: { name: 'MessagePage', schema: messagePageSchema } },
    },
    errors: [400, 401, 404],
  },
  {
    method: 'post',
    path: '/me/conversations/{id}/messages',
    operationId: 'sendMessage',
    tag,
    summary: 'Escribe en una conversación propia (texto plano, saneado en el servidor)',
    auth: 'bearer',
    requestBody: { name: 'SendMessageRequest', schema: sendMessageRequestSchema },
    responses: {
      201: { description: 'Mensaje enviado', body: { name: 'Message', schema: messageSchema } },
    },
    errors: [400, 401, 403, 404, 409, 429],
  },
  {
    method: 'post',
    path: '/me/conversations/{id}/read',
    operationId: 'markConversationRead',
    tag,
    summary: 'Marca como leída una conversación propia',
    auth: 'bearer',
    responses: { 204: { description: 'Conversación leída' } },
    errors: [401, 404],
  },
];
