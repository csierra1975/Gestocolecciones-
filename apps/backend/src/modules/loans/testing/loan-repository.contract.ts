import type { LoanRepository } from '../application/ports/loan-repository.js';
import { Loan } from '../domain/loan.js';

export const CONTRACT_ADA = '00000000-0000-7000-8000-000000000001';
export const CONTRACT_BOB = '00000000-0000-7000-8000-000000000002';
export const CONTRACT_COLLECTION = '00000000-0000-7000-8000-0000000000c1';
export const CONTRACT_ITEMS = [
  '00000000-0000-7000-8000-00000000a001',
  '00000000-0000-7000-8000-00000000a002',
  '00000000-0000-7000-8000-00000000a003',
] as const;

const T0 = new Date('2026-06-01T10:00:00.000Z');
let counter = 0;

export const aLoan = (
  overrides: { ownerId?: string; itemId?: string; dueDate?: string; now?: Date } = {},
): Loan => {
  const created = Loan.create({
    id: `00000000-0000-7000-8000-00000000f${String(++counter).padStart(3, '0')}`,
    ownerId: overrides.ownerId ?? CONTRACT_ADA,
    itemId: overrides.itemId ?? CONTRACT_ITEMS[0],
    itemTitle: 'Chrono Trigger',
    borrower: 'Marta',
    now: overrides.now ?? T0,
    ...(overrides.dueDate ? { dueDate: overrides.dueDate } : {}),
  });
  if (!created.ok) throw new Error('setup');
  return created.value;
};

/** Contrato de LoanRepository, para el fake y el adaptador de PostgreSQL. */
export function loanRepositoryContract(name: string, setup: () => Promise<LoanRepository>) {
  describe(`LoanRepository (${name})`, () => {
    let repo: LoanRepository;

    beforeEach(async () => {
      repo = await setup();
    });

    it('guarda un préstamo y lo recupera solo para su dueña', async () => {
      const loan = aLoan({ dueDate: '2026-07-01' });
      await repo.insert(loan);
      expect((await repo.findOwned(loan.id, CONTRACT_ADA))?.toProps()).toEqual(loan.toProps());
      expect(await repo.findOwned(loan.id, CONTRACT_BOB)).toBeNull();
    });

    it('sabe si un ítem tiene un préstamo activo, y deja de tenerlo al devolverlo', async () => {
      const loan = aLoan();
      await repo.insert(loan);
      expect(await repo.hasActiveLoan(CONTRACT_ITEMS[0])).toBe(true);
      expect(await repo.hasActiveLoan(CONTRACT_ITEMS[1])).toBe(false);
      loan.markReturned(new Date('2026-06-05T10:00:00.000Z'));
      expect(await repo.saveReturn(loan)).toBe(true);
      expect(await repo.hasActiveLoan(CONTRACT_ITEMS[0])).toBe(false);
    });

    it('permite prestar de nuevo un ítem ya devuelto, pero no dos préstamos activos a la vez', async () => {
      const first = aLoan();
      await repo.insert(first);
      expect(await repo.insert(aLoan())).toBe(false);
      first.markReturned(new Date('2026-06-05T10:00:00.000Z'));
      await repo.saveReturn(first);
      expect(await repo.insert(aLoan())).toBe(true);
    });

    it('lista activos o devueltos de una persona, del más reciente al más antiguo', async () => {
      const old = aLoan({ itemId: CONTRACT_ITEMS[0], now: new Date('2026-06-01T10:00:00.000Z') });
      const recent = aLoan({
        itemId: CONTRACT_ITEMS[1],
        now: new Date('2026-06-02T10:00:00.000Z'),
      });
      const done = aLoan({ itemId: CONTRACT_ITEMS[2] });
      const others = aLoan({ ownerId: CONTRACT_BOB, itemId: CONTRACT_ITEMS[2] });
      for (const l of [old, recent, done]) await repo.insert(l);
      done.markReturned(new Date('2026-06-03T10:00:00.000Z'));
      await repo.saveReturn(done);
      await repo.insert(others);
      expect((await repo.listByOwner(CONTRACT_ADA, 'active')).map((l) => l.id)).toEqual([
        recent.id,
        old.id,
      ]);
      expect((await repo.listByOwner(CONTRACT_ADA, 'returned')).map((l) => l.id)).toEqual([
        done.id,
      ]);
    });

    it('encuentra los vencidos sin avisar, y no los repite una vez avisados', async () => {
      const late = aLoan({ itemId: CONTRACT_ITEMS[0], dueDate: '2026-06-10' });
      const onTime = aLoan({ itemId: CONTRACT_ITEMS[1], dueDate: '2026-06-20' });
      const noDate = aLoan({ itemId: CONTRACT_ITEMS[2] });
      for (const l of [late, onTime, noDate]) await repo.insert(l);
      expect((await repo.findToRemind('2026-06-15', 10)).map((l) => l.id)).toEqual([late.id]);
      late.markReminded(new Date('2026-06-15T08:00:00.000Z'));
      expect(await repo.saveReminder(late)).toBe(true);
      expect(await repo.findToRemind('2026-06-15', 10)).toEqual([]);
      expect(await repo.saveReminder(late)).toBe(false);
    });

    it('solo devuelve una vez aunque lleguen dos devoluciones a la vez', async () => {
      const loan = aLoan();
      await repo.insert(loan);
      const [first, second] = [Loan.restore(loan.toProps()), Loan.restore(loan.toProps())];
      first.markReturned(new Date('2026-06-05T10:00:00.000Z'));
      second.markReturned(new Date('2026-06-05T10:00:01.000Z'));
      expect(await repo.saveReturn(first)).toBe(true);
      expect(await repo.saveReturn(second)).toBe(false);
      expect((await repo.findOwned(loan.id, CONTRACT_ADA))?.toProps().returnedAt).toEqual(
        new Date('2026-06-05T10:00:00.000Z'),
      );
    });

    it('un aviso leído antes de una devolución no reactiva el préstamo', async () => {
      const loan = aLoan({ dueDate: '2026-06-10' });
      await repo.insert(loan);
      const [toRemind] = await repo.findToRemind('2026-06-15', 10);
      if (!toRemind) throw new Error('setup');
      loan.markReturned(new Date('2026-06-15T09:00:00.000Z'));
      await repo.saveReturn(loan);
      toRemind.markReminded(new Date('2026-06-15T09:00:01.000Z'));
      expect(await repo.saveReminder(toRemind)).toBe(false);
      const stored = await repo.findOwned(loan.id, CONTRACT_ADA);
      expect(stored?.active).toBe(false);
      expect(stored?.toProps().remindedAt).toBeNull();
    });

    it('respeta el límite de la pasada', async () => {
      await repo.insert(aLoan({ itemId: CONTRACT_ITEMS[0], dueDate: '2026-06-10' }));
      await repo.insert(aLoan({ itemId: CONTRACT_ITEMS[1], dueDate: '2026-06-11' }));
      expect(await repo.findToRemind('2026-06-15', 1)).toHaveLength(1);
    });
  });
}
