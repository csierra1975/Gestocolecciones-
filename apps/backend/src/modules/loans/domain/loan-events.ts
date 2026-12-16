import type { DomainEvent } from '../../../shared-kernel/domain/domain-event.js';

/** Un préstamo ha pasado su fecha de devolución: se avisa a quien prestó. */
export interface LoanOverdue extends DomainEvent {
  readonly type: 'LoanOverdue';
  readonly loanId: string;
  readonly ownerId: string;
  readonly ownerHandle: string;
  readonly ownerDisplayName: string | null;
  readonly itemId: string;
  readonly itemTitle: string;
}
