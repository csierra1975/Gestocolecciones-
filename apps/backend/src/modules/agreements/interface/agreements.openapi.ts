import {
  agreementPageSchema,
  agreementSchema,
  agreementTransitionRequestSchema,
  listAgreementsQuerySchema,
  proposeAgreementRequestSchema,
} from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Agreements';
const agreement = { name: 'Agreement', schema: agreementSchema };

const transition = (action: string, summary: string): ApiOperation => ({
  method: 'post',
  path: `/me/agreements/{id}/${action}`,
  operationId: `${action}Agreement`,
  tag,
  summary,
  auth: 'bearer',
  requestBody: { name: 'AgreementTransitionRequest', schema: agreementTransitionRequestSchema },
  responses: { 200: { description: 'Acuerdo actualizado', body: agreement } },
  errors: [400, 401, 403, 404, 409],
});

/** Contrato OpenAPI de los acuerdos. */
export const AGREEMENTS_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/me/agreements',
    operationId: 'listAgreements',
    tag,
    summary: 'Mis acuerdos, el más reciente primero, con filtro opcional por estado',
    auth: 'bearer',
    query: listAgreementsQuerySchema,
    responses: {
      200: {
        description: 'Acuerdos',
        body: { name: 'AgreementPage', schema: agreementPageSchema },
      },
    },
    errors: [400, 401],
  },
  {
    method: 'post',
    path: '/me/agreements',
    operationId: 'proposeAgreement',
    tag,
    summary:
      'Registra un acuerdo de compraventa o intercambio con otra persona (precio, envío e ítems) y reserva mis ítems; solo constancia, sin valor legal',
    auth: 'bearer',
    requestBody: { name: 'ProposeAgreementRequest', schema: proposeAgreementRequestSchema },
    responses: { 201: { description: 'Acuerdo propuesto', body: agreement } },
    errors: [400, 401, 403, 404, 409, 429],
  },
  {
    method: 'get',
    path: '/me/agreements/{id}',
    operationId: 'getAgreement',
    tag,
    summary: 'Un acuerdo en el que participo, con lo que puedo hacer ahora',
    auth: 'bearer',
    responses: { 200: { description: 'Acuerdo', body: agreement } },
    errors: [401, 404],
  },
  transition('accept', 'Acepta los términos de un acuerdo recibido y reserva mis ítems'),
  transition('reject', 'Rechaza un acuerdo recibido; los ítems quedan libres'),
  transition(
    'cancel',
    'Retira un acuerdo propio o cancela uno aceptado (cualquiera de las dos partes); los ítems quedan libres',
  ),
  transition(
    'confirm',
    'Confirma que el acuerdo se cumplió; al confirmar las dos partes, los ítems pasan a vendidos',
  ),
];
