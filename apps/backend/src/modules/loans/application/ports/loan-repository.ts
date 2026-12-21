import type { Loan } from '../../domain/loan.js';

export interface LoanRepository {
  /**
   * Guarda un préstamo nuevo. Devuelve `false` si el ítem ya tiene otro activo: lo garantiza el
   * índice único parcial, así que dos peticiones simultáneas no pueden prestar el mismo ítem.
   */
  insert(loan: Loan): Promise<boolean>;
  /**
   * Anota la devolución solo si el préstamo seguía activo. Devuelve `false` si ya estaba
   * devuelto (otra petición se adelantó).
   */
  saveReturn(loan: Loan): Promise<boolean>;
  /**
   * Anota el aviso de retraso solo si el préstamo sigue activo y sin avisar. Devuelve `false`
   * si se devolvió o se avisó entretanto: así una devolución simultánea no se pierde y no se
   * avisa dos veces.
   */
  saveReminder(loan: Loan): Promise<boolean>;
  findOwned(id: string, ownerId: string): Promise<Loan | null>;
  /** Del más reciente al más antiguo. */
  listByOwner(ownerId: string, status: 'active' | 'returned'): Promise<Loan[]>;
  hasActiveLoan(itemId: string): Promise<boolean>;
  /** Préstamos sin devolver, con la fecha pasada (`today` es AAAA-MM-DD) y sin avisar aún. */
  findToRemind(today: string, limit: number): Promise<Loan[]>;
}

export const LOAN_REPOSITORY = Symbol('LoanRepository');
