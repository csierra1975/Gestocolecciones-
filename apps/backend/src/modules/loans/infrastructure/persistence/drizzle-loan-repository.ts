import { and, desc, eq, isNotNull, isNull, lt } from 'drizzle-orm';
import { isUniqueViolation } from '../../../../infrastructure/database/pg-errors.js';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { LoanRepository } from '../../application/ports/loan-repository.js';
import { Loan } from '../../domain/loan.js';
import { loans, type LoanRow } from './loans.schema.js';

export class DrizzleLoanRepository implements LoanRepository {
  constructor(private readonly db: Database) {}

  async insert(loan: Loan): Promise<boolean> {
    try {
      await this.db.insert(loans).values(toRow(loan));
      return true;
    } catch (error) {
      if (isUniqueViolation(error, ACTIVE_LOAN_UNIQUE)) return false;
      throw error;
    }
  }

  async saveReturn(loan: Loan): Promise<boolean> {
    const { returnedAt } = loan.toProps();
    const updated = await this.db
      .update(loans)
      .set({ returnedAt })
      .where(and(eq(loans.id, loan.id), isNull(loans.returnedAt)))
      .returning({ id: loans.id });
    return updated.length === 1;
  }

  async saveReminder(loan: Loan): Promise<boolean> {
    const { remindedAt } = loan.toProps();
    const updated = await this.db
      .update(loans)
      .set({ remindedAt })
      .where(and(eq(loans.id, loan.id), isNull(loans.returnedAt), isNull(loans.remindedAt)))
      .returning({ id: loans.id });
    return updated.length === 1;
  }

  async findOwned(id: string, ownerId: string): Promise<Loan | null> {
    const [row] = await this.db
      .select()
      .from(loans)
      .where(and(eq(loans.id, id), eq(loans.ownerId, ownerId)));
    return row ? toLoan(row) : null;
  }

  async listByOwner(ownerId: string, status: 'active' | 'returned'): Promise<Loan[]> {
    const rows = await this.db
      .select()
      .from(loans)
      .where(
        and(
          eq(loans.ownerId, ownerId),
          status === 'active' ? isNull(loans.returnedAt) : isNotNull(loans.returnedAt),
        ),
      )
      .orderBy(desc(loans.lentAt), desc(loans.id));
    return rows.map(toLoan);
  }

  async hasActiveLoan(itemId: string): Promise<boolean> {
    const rows = await this.db
      .select({ id: loans.id })
      .from(loans)
      .where(and(eq(loans.itemId, itemId), isNull(loans.returnedAt)))
      .limit(1);
    return rows.length > 0;
  }

  async findToRemind(today: string, limit: number): Promise<Loan[]> {
    const rows = await this.db
      .select()
      .from(loans)
      .where(and(isNull(loans.returnedAt), isNull(loans.remindedAt), lt(loans.dueDate, today)))
      .orderBy(loans.dueDate, loans.id)
      .limit(limit);
    return rows.map(toLoan);
  }
}

const ACTIVE_LOAN_UNIQUE = 'loans_one_active_per_item_idx';

function toRow(loan: Loan): LoanRow {
  return loan.toProps();
}

function toLoan(row: LoanRow): Loan {
  return Loan.restore(row);
}
