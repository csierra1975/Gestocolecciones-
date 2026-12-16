import { describe, expect, it } from 'vitest';
import { Loan, type CreateLoanProps } from './loan.js';

const NOW = new Date('2026-06-10T10:00:00.000Z');
const base: CreateLoanProps = {
  id: 'l1',
  ownerId: 'o1',
  itemId: 'i1',
  itemTitle: 'Chrono Trigger',
  borrower: '  Marta   Pérez ',
  now: NOW,
};

const issues = (over: Partial<CreateLoanProps>) => {
  const r = Loan.create({ ...base, ...over });
  return r.ok ? [] : r.error.issues;
};

describe('Loan', () => {
  it('crea un préstamo limpiando el nombre', () => {
    const r = Loan.create({ ...base, note: ' con la caja ', dueDate: '2026-06-10' });
    expect(r.ok && r.value.toProps()).toMatchObject({
      borrower: 'Marta Pérez',
      note: 'con la caja',
      dueDate: '2026-06-10',
      returnedAt: null,
      remindedAt: null,
    });
  });

  it('rechaza nombre vacío, largo o con enlaces', () => {
    expect(issues({ borrower: '   ' })).toEqual([{ path: 'borrower', code: 'required' }]);
    expect(issues({ borrower: 'a'.repeat(81) })).toEqual([{ path: 'borrower', code: 'too_long' }]);
    expect(issues({ borrower: 'http://x.es' })).toEqual([
      { path: 'borrower', code: 'links_not_allowed' },
    ]);
  });

  it('rechaza notas largas o con enlaces', () => {
    expect(issues({ note: 'a'.repeat(301) })).toEqual([{ path: 'note', code: 'too_long' }]);
    expect(issues({ note: 'mira www.x.es' })).toEqual([
      { path: 'note', code: 'links_not_allowed' },
    ]);
  });

  it('rechaza fechas inventadas o pasadas', () => {
    expect(issues({ dueDate: '2026-02-30' })).toEqual([{ path: 'dueDate', code: 'invalid_date' }]);
    expect(issues({ dueDate: 'mañana' })).toEqual([{ path: 'dueDate', code: 'invalid_date' }]);
    expect(issues({ dueDate: '2026-06-09' })).toEqual([{ path: 'dueDate', code: 'in_the_past' }]);
  });

  it('está vencido solo si sigue prestado y pasó el día previsto', () => {
    const r = Loan.create({ ...base, dueDate: '2026-06-12' });
    if (!r.ok) throw new Error('setup');
    const loan = r.value;
    expect(loan.isOverdue('2026-06-12')).toBe(false);
    expect(loan.isOverdue('2026-06-13')).toBe(true);
    loan.markReturned(NOW);
    expect(loan.isOverdue('2026-06-13')).toBe(false);
  });

  it('sin fecha nunca vence, y no se devuelve dos veces', () => {
    const r = Loan.create(base);
    if (!r.ok) throw new Error('setup');
    expect(r.value.isOverdue('2099-01-01')).toBe(false);
    expect(r.value.markReturned(NOW).ok).toBe(true);
    const again = r.value.markReturned(NOW);
    expect(!again.ok && again.error.code).toBe('loan_already_returned');
  });
});
