import * as z from 'zod';

export const LOAN_BORROWER_MAX_LENGTH = 80;
export const LOAN_NOTE_MAX_LENGTH = 300;

/**
 * POST /me/loans: presta un ítem propio. `borrower` es un nombre en texto libre (quien lo recibe
 * no tiene por qué usar la app). `dueDate` (AAAA-MM-DD) es cuándo debería volver: pasado ese día
 * sin devolverse, la app avisa una vez.
 */
export const lendItemRequestSchema = z.strictObject({
  itemId: z.uuid(),
  borrower: z.string().max(LOAN_BORROWER_MAX_LENGTH * 2),
  note: z
    .string()
    .max(LOAN_NOTE_MAX_LENGTH * 2)
    .optional(),
  dueDate: z.iso.date().optional(),
});
export type LendItemRequest = z.infer<typeof lendItemRequestSchema>;

export const loanStatusSchema = z.enum(['active', 'returned']);
export type LoanStatus = z.infer<typeof loanStatusSchema>;

/** GET /me/loans: por defecto, los préstamos activos. */
export const listLoansQuerySchema = z.strictObject({ status: loanStatusSchema.default('active') });
export type ListLoansQuery = z.infer<typeof listLoansQuerySchema>;

export const loanSchema = z.object({
  id: z.uuid(),
  itemId: z.uuid(),
  /** Título del ítem cuando se prestó. */
  itemTitle: z.string(),
  borrower: z.string(),
  note: z.string().nullable(),
  lentAt: z.iso.datetime(),
  dueDate: z.iso.date().nullable(),
  returnedAt: z.iso.datetime().nullable(),
  /** Sin devolver y pasada la fecha prevista. */
  overdue: z.boolean(),
});
export type Loan = z.infer<typeof loanSchema>;

export const loanListSchema = z.object({ items: z.array(loanSchema) });
export type LoanList = z.infer<typeof loanListSchema>;
