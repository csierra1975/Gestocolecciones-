import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  lendItemRequestSchema,
  listLoansQuerySchema,
  type LendItemRequest,
  type ListLoansQuery,
  type Loan as LoanDto,
  type LoanList,
} from '@gestocolecciones/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { LendItem, ListLoans, ReturnLoan } from '../application/loan-use-cases.js';
import type { Loan } from '../domain/loan.js';

const toDto = (loan: Loan, overdue: boolean): LoanDto => {
  const p = loan.toProps();
  return {
    id: p.id,
    itemId: p.itemId,
    itemTitle: p.itemTitle,
    borrower: p.borrower,
    note: p.note,
    lentAt: p.lentAt.toISOString(),
    dueDate: p.dueDate,
    returnedAt: p.returnedAt?.toISOString() ?? null,
    overdue,
  };
};

/** Mis préstamos: siempre son privados. */
@Controller('me/loans')
export class LoansController {
  constructor(
    @Inject(LendItem) private readonly lend: LendItem,
    @Inject(ListLoans) private readonly list: ListLoans,
    @Inject(ReturnLoan) private readonly giveBack: ReturnLoan,
  ) {}

  @Get()
  async loans(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(listLoansQuerySchema)) query: ListLoansQuery,
  ): Promise<LoanList> {
    const views = await this.list.execute({ userId: user.userId, status: query.status });
    return { items: views.map((v) => toDto(v.loan, v.overdue)) };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(lendItemRequestSchema)) body: LendItemRequest,
  ): Promise<LoanDto> {
    return toDto(unwrapOrThrow(await this.lend.execute({ userId: user.userId, ...body })), false);
  }

  @Post(':id/return')
  @HttpCode(HttpStatus.OK)
  async returned(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidParamPipe('loan_not_found')) id: string,
  ): Promise<LoanDto> {
    return toDto(
      unwrapOrThrow(await this.giveBack.execute({ userId: user.userId, loanId: id })),
      false,
    );
  }
}
