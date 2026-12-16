import { LOAN_BORROWER_MAX_LENGTH, LOAN_NOTE_MAX_LENGTH } from '@gestocolecciones/contracts';
import {
  ConflictError,
  ValidationError,
  type FieldIssue,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';

export interface LoanProps {
  readonly id: string;
  readonly ownerId: string;
  readonly itemId: string;
  /** Título del ítem al prestarlo: el listado no depende de collections. */
  readonly itemTitle: string;
  readonly borrower: string;
  readonly note: string | null;
  readonly lentAt: Date;
  /** Día previsto de devolución, AAAA-MM-DD. */
  readonly dueDate: string | null;
  readonly returnedAt: Date | null;
  /** Cuándo se avisó del retraso (una sola vez). */
  readonly remindedAt: Date | null;
}

export interface CreateLoanProps {
  readonly id: string;
  readonly ownerId: string;
  readonly itemId: string;
  readonly itemTitle: string;
  readonly borrower: string;
  readonly note?: string | undefined;
  readonly dueDate?: string | undefined;
  readonly now: Date;
}

const LINK = /https?:\/\/|www\./i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Texto plano: sin caracteres de control y sin espacios de más. */
function plain(raw: string): string {
  let text = '';
  for (const char of raw.replace(/\r\n?/g, '\n')) {
    const code = char.charCodeAt(0);
    if (code === 10 || code === 9 || (code >= 32 && code !== 127)) text += char;
  }
  return text.trim();
}

/** El día (UTC) de un instante, como AAAA-MM-DD. */
export const dayOf = (date: Date): string => date.toISOString().slice(0, 10);

function isRealDay(value: string): boolean {
  if (!DAY.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && dayOf(date) === value;
}

/**
 * Un ítem prestado a alguien (ADR 050). Un ítem solo puede estar prestado una vez a la vez; al
 * devolverlo el préstamo queda en el historial.
 */
export class Loan {
  private constructor(private props: LoanProps) {}

  static create(input: CreateLoanProps): Result<Loan, ValidationError> {
    const issues: FieldIssue[] = [];
    const borrower = plain(input.borrower).replace(/\s+/g, ' ');
    if (borrower === '') issues.push({ path: 'borrower', code: 'required' });
    else if (borrower.length > LOAN_BORROWER_MAX_LENGTH) {
      issues.push({ path: 'borrower', code: 'too_long' });
    } else if (LINK.test(borrower)) issues.push({ path: 'borrower', code: 'links_not_allowed' });

    const note = input.note === undefined ? '' : plain(input.note);
    if (note.length > LOAN_NOTE_MAX_LENGTH) issues.push({ path: 'note', code: 'too_long' });
    else if (LINK.test(note)) issues.push({ path: 'note', code: 'links_not_allowed' });

    if (input.dueDate !== undefined) {
      if (!isRealDay(input.dueDate)) issues.push({ path: 'dueDate', code: 'invalid_date' });
      else if (input.dueDate < dayOf(input.now))
        issues.push({ path: 'dueDate', code: 'in_the_past' });
    }
    if (issues.length > 0) return err(new ValidationError(issues));
    return ok(
      new Loan({
        id: input.id,
        ownerId: input.ownerId,
        itemId: input.itemId,
        itemTitle: input.itemTitle,
        borrower,
        note: note === '' ? null : note,
        lentAt: input.now,
        dueDate: input.dueDate ?? null,
        returnedAt: null,
        remindedAt: null,
      }),
    );
  }

  static restore(props: LoanProps): Loan {
    return new Loan({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get ownerId(): string {
    return this.props.ownerId;
  }

  get itemId(): string {
    return this.props.itemId;
  }

  get active(): boolean {
    return this.props.returnedAt === null;
  }

  /** Sin devolver y con el día previsto ya pasado (`today` es AAAA-MM-DD). */
  isOverdue(today: string): boolean {
    return this.active && this.props.dueDate !== null && this.props.dueDate < today;
  }

  markReturned(now: Date): Result<void, ConflictError> {
    if (!this.active) return err(new ConflictError('loan_already_returned'));
    this.props = { ...this.props, returnedAt: now };
    return ok(undefined);
  }

  /** Anota que ya se avisó del retraso. */
  markReminded(now: Date): void {
    this.props = { ...this.props, remindedAt: now };
  }

  toProps(): LoanProps {
    return { ...this.props };
  }
}
