import type { Loan } from '../../domain/loan.js';

export interface LoanRepository {
  insert(loan: Loan): Promise<void>;
  save(loan: Loan): Promise<void>;
  findOwned(id: string, ownerId: string): Promise<Loan | null>;
  /** Del más reciente al más antiguo. */
  listByOwner(ownerId: string, status: 'active' | 'returned'): Promise<Loan[]>;
  hasActiveLoan(itemId: string): Promise<boolean>;
  /** Préstamos sin devolver, con la fecha pasada (`today` es AAAA-MM-DD) y sin avisar aún. */
  findToRemind(today: string, limit: number): Promise<Loan[]>;
}

export const LOAN_REPOSITORY = Symbol('LoanRepository');
