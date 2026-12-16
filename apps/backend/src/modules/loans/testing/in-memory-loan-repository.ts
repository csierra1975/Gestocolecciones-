import type { LoanRepository } from '../application/ports/loan-repository.js';
import { Loan } from '../domain/loan.js';

/** Fake en memoria del puerto LoanRepository, con la misma semántica que el de PostgreSQL. */
export class InMemoryLoanRepository implements LoanRepository {
  private readonly rows = new Map<string, Loan>();

  insert(loan: Loan): Promise<void> {
    if (this.rows.has(loan.id)) return Promise.reject(new Error(`Préstamo duplicado: ${loan.id}`));
    if ([...this.rows.values()].some((l) => l.itemId === loan.itemId && l.active && loan.active)) {
      return Promise.reject(new Error('El ítem ya está prestado'));
    }
    this.rows.set(loan.id, Loan.restore(loan.toProps()));
    return Promise.resolve();
  }

  save(loan: Loan): Promise<void> {
    this.rows.set(loan.id, Loan.restore(loan.toProps()));
    return Promise.resolve();
  }

  findOwned(id: string, ownerId: string): Promise<Loan | null> {
    const found = this.rows.get(id);
    return Promise.resolve(found?.ownerId === ownerId ? Loan.restore(found.toProps()) : null);
  }

  listByOwner(ownerId: string, status: 'active' | 'returned'): Promise<Loan[]> {
    return Promise.resolve(
      [...this.rows.values()]
        .filter((l) => l.ownerId === ownerId && l.active === (status === 'active'))
        .sort(
          (a, b) =>
            b.toProps().lentAt.getTime() - a.toProps().lentAt.getTime() || b.id.localeCompare(a.id),
        )
        .map((l) => Loan.restore(l.toProps())),
    );
  }

  hasActiveLoan(itemId: string): Promise<boolean> {
    return Promise.resolve([...this.rows.values()].some((l) => l.itemId === itemId && l.active));
  }

  findToRemind(today: string, limit: number): Promise<Loan[]> {
    return Promise.resolve(
      [...this.rows.values()]
        .filter((l) => l.isOverdue(today) && l.toProps().remindedAt === null)
        .sort(
          (a, b) =>
            (a.toProps().dueDate ?? '').localeCompare(b.toProps().dueDate ?? '') ||
            a.id.localeCompare(b.id),
        )
        .slice(0, limit)
        .map((l) => Loan.restore(l.toProps())),
    );
  }
}
