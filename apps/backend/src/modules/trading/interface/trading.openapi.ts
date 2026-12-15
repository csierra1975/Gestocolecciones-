import {
  acceptTradeRequestSchema,
  listTradesQuerySchema,
  proposeTradeRequestSchema,
  reputationSchema,
  reviewTradeRequestSchema,
  tradePageSchema,
  tradeSchema,
  tradeTransitionRequestSchema,
} from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Trading';
const trade = { name: 'Trade', schema: tradeSchema };

const transition = (action: string, summary: string, allowed: readonly number[]): ApiOperation => ({
  method: 'post',
  path: `/me/trades/{id}/${action}`,
  operationId: `${action}Trade`,
  tag,
  summary,
  auth: 'bearer',
  requestBody:
    action === 'accept'
      ? { name: 'AcceptTradeRequest', schema: acceptTradeRequestSchema }
      : { name: 'TradeTransitionRequest', schema: tradeTransitionRequestSchema },
  responses: { 200: { description: 'Intercambio actualizado', body: trade } },
  errors: allowed,
});

/** Contrato OpenAPI de los intercambios. */
export const TRADING_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/me/trades',
    operationId: 'listTrades',
    tag,
    summary: 'Mis intercambios, el más reciente primero, con filtro opcional por estado',
    auth: 'bearer',
    query: listTradesQuerySchema,
    responses: {
      200: { description: 'Intercambios', body: { name: 'TradePage', schema: tradePageSchema } },
    },
    errors: [400, 401],
  },
  {
    method: 'post',
    path: '/me/trades',
    operationId: 'proposeTrade',
    tag,
    summary:
      'Propone cambiar un ítem propio por uno público de otra persona (solo ítems, sin dinero; hace falta perfil)',
    auth: 'bearer',
    requestBody: { name: 'ProposeTradeRequest', schema: proposeTradeRequestSchema },
    responses: { 201: { description: 'Intercambio propuesto', body: trade } },
    errors: [400, 401, 403, 404, 409, 429],
  },
  {
    method: 'get',
    path: '/me/trades/{id}',
    operationId: 'getTrade',
    tag,
    summary: 'Un intercambio propio, con lo que puede hacer ahora quien consulta',
    auth: 'bearer',
    responses: { 200: { description: 'Intercambio', body: trade } },
    errors: [401, 404],
  },
  transition(
    'accept',
    'Acepta una propuesta recibida y elige dónde guardar lo que reciba',
    [400, 401, 403, 404, 409],
  ),
  transition('reject', 'Rechaza una propuesta recibida', [400, 401, 403, 404, 409]),
  transition(
    'cancel',
    'Retira una propuesta propia o cancela un intercambio aceptado (cualquiera de las dos partes)',
    [400, 401, 403, 404, 409],
  ),
  transition(
    'confirm',
    'Confirma el intercambio aceptado; al confirmar las dos partes se completa y cambian de manos los ítems',
    [400, 401, 403, 404, 409],
  ),
  {
    method: 'post',
    path: '/me/trades/{id}/review',
    operationId: 'reviewTrade',
    tag,
    summary:
      'Valora a la otra parte de un intercambio completado (una vez, de 1 a 5 y un comentario sin enlaces)',
    auth: 'bearer',
    requestBody: { name: 'ReviewTradeRequest', schema: reviewTradeRequestSchema },
    responses: { 201: { description: 'Intercambio con mi valoración', body: trade } },
    errors: [400, 401, 404, 409],
  },
  {
    method: 'get',
    path: '/profiles/{handle}/reputation',
    operationId: 'getReputation',
    tag,
    summary: 'Reputación pública de una persona: intercambios completados y media de valoraciones',
    auth: 'none',
    responses: {
      200: { description: 'Reputación', body: { name: 'Reputation', schema: reputationSchema } },
    },
    errors: [404],
  },
];
