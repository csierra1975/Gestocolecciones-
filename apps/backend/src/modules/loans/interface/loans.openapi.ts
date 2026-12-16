import {
  lendItemRequestSchema,
  loanListSchema,
  loanSchema,
  listLoansQuerySchema,
} from '@gestocolecciones/contracts';
import type { ApiOperation } from '../../../openapi/api-operation.js';

const tag = 'Loans';

/** Contrato OpenAPI de los préstamos. */
export const LOANS_OPERATIONS: readonly ApiOperation[] = [
  {
    method: 'get',
    path: '/me/loans',
    operationId: 'listLoans',
    tag,
    summary: 'Mis préstamos, activos (por defecto) o ya devueltos, del más reciente al más antiguo',
    auth: 'bearer',
    query: listLoansQuerySchema,
    responses: {
      200: { description: 'Préstamos', body: { name: 'LoanList', schema: loanListSchema } },
    },
    errors: [400, 401],
  },
  {
    method: 'post',
    path: '/me/loans',
    operationId: 'lendItem',
    tag,
    summary: 'Presta un ítem propio; pasada la fecha prevista sin devolverlo, la app avisa una vez',
    auth: 'bearer',
    requestBody: { name: 'LendItemRequest', schema: lendItemRequestSchema },
    responses: {
      201: { description: 'Préstamo creado', body: { name: 'Loan', schema: loanSchema } },
    },
    errors: [400, 401, 404, 409],
  },
  {
    method: 'post',
    path: '/me/loans/{id}/return',
    operationId: 'returnLoan',
    tag,
    summary: 'Marca un préstamo como devuelto',
    auth: 'bearer',
    responses: {
      200: { description: 'Préstamo devuelto', body: { name: 'Loan', schema: loanSchema } },
    },
    errors: [401, 404, 409],
  },
];
