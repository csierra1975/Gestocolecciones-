import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { DomainEventPublisher } from '../../../shared-kernel/application/ports/domain-event-publisher.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { dayOf, Loan } from '../domain/loan.js';
import type { LoanOverdue } from '../domain/loan-events.js';
import type { Directory, Inventory } from './ports/inventory.js';
import type { LoanRepository } from './ports/loan-repository.js';

export interface LendItemCommand {
  readonly userId: string;
  readonly itemId: string;
  readonly borrower: string;
  readonly note?: string | undefined;
  readonly dueDate?: string | undefined;
}

export class LendItem {
  constructor(
    private readonly loans: LoanRepository,
    private readonly inventory: Inventory,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: LendItemCommand,
  ): Promise<Result<Loan, ValidationError | NotFoundError | ConflictError>> {
    const item = await this.inventory.find(command.itemId);
    if (item?.ownerId !== command.userId) return err(new NotFoundError('item_not_found'));
    const loan = Loan.create({
      id: this.ids.next(),
      ownerId: command.userId,
      itemId: item.id,
      itemTitle: item.title,
      borrower: command.borrower,
      note: command.note,
      dueDate: command.dueDate,
      now: this.clock.now(),
    });
    if (!loan.ok) return loan;
    if (await this.loans.hasActiveLoan(item.id)) return err(new ConflictError('item_already_lent'));
    // La comprobación de arriba es solo un atajo: quien decide es el índice único al guardar.
    if (!(await this.loans.insert(loan.value))) return err(new ConflictError('item_already_lent'));
    return ok(loan.value);
  }
}

export interface LoanView {
  readonly loan: Loan;
  readonly overdue: boolean;
}

export class ListLoans {
  constructor(
    private readonly loans: LoanRepository,
    private readonly clock: Clock,
  ) {}

  async execute(query: { userId: string; status: 'active' | 'returned' }): Promise<LoanView[]> {
    const today = dayOf(this.clock.now());
    return (await this.loans.listByOwner(query.userId, query.status)).map((loan) => ({
      loan,
      overdue: loan.isOverdue(today),
    }));
  }
}

export class ReturnLoan {
  constructor(
    private readonly loans: LoanRepository,
    private readonly clock: Clock,
  ) {}

  async execute(command: {
    userId: string;
    loanId: string;
  }): Promise<Result<Loan, NotFoundError | ConflictError>> {
    const loan = await this.loans.findOwned(command.loanId, command.userId);
    if (!loan) return err(new NotFoundError('loan_not_found'));
    const returned = loan.markReturned(this.clock.now());
    if (!returned.ok) return returned;
    if (!(await this.loans.saveReturn(loan)))
      return err(new ConflictError('loan_already_returned'));
    return ok(loan);
  }
}

export const REMINDER_BATCH_SIZE = 100;

/**
 * Pasada periódica: por cada préstamo vencido sin avisar, anota el aviso y publica
 * `LoanOverdue`. Se anota antes de publicar: si algo falla no se repite (como mucho una vez).
 */
export class RemindOverdueLoans {
  constructor(
    private readonly loans: LoanRepository,
    private readonly directory: Directory,
    private readonly events: DomainEventPublisher,
    private readonly clock: Clock,
  ) {}

  async execute(): Promise<number> {
    const now = this.clock.now();
    const due = await this.loans.findToRemind(dayOf(now), REMINDER_BATCH_SIZE);
    let reminded = 0;
    for (const loan of due) {
      const owner = await this.directory.find(loan.ownerId);
      loan.markReminded(now);
      // Si se devolvió o se avisó mientras tanto (otra pasada a la vez), no se avisa.
      if (!(await this.loans.saveReminder(loan))) continue;
      if (!owner) continue;
      const p = loan.toProps();
      const event: LoanOverdue = {
        type: 'LoanOverdue',
        occurredAt: now,
        loanId: p.id,
        ownerId: p.ownerId,
        ownerHandle: owner.handle,
        ownerDisplayName: owner.displayName,
        itemId: p.itemId,
        itemTitle: p.itemTitle,
      };
      await this.events.publish([event]);
      reminded += 1;
    }
    return reminded;
  }
}
