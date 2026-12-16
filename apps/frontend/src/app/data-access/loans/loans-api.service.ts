import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { LendItemRequest } from '../api/generated/models/lend-item-request';
import type { Loan } from '../api/generated/models/loan';
import type { LoanList } from '../api/generated/models/loan-list';
import { LoansService } from '../api/generated/services/loans.service';

export type { LendItemRequest, Loan, LoanList };
export const LOAN_BORROWER_MAX_LENGTH = 80;
export const LOAN_NOTE_MAX_LENGTH = 300;

/** Préstamos sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class LoansApi {
  private readonly loans = inject(LoansService);

  list(status: 'active' | 'returned'): Observable<LoanList> {
    return this.loans.listLoans({ status });
  }

  lend(body: LendItemRequest): Observable<Loan> {
    return this.loans.lendItem({ body });
  }

  giveBack(id: string): Observable<Loan> {
    return this.loans.returnLoan({ id });
  }
}
