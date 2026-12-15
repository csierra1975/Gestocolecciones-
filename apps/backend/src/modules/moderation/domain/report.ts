import { REPORT_DETAILS_MAX_LENGTH } from '@gestocolecciones/contracts';
import type { ReportKind, ReportReason, ReportStatus } from '@gestocolecciones/contracts';
import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';

/** Dónde ver lo denunciado, si sigue siendo público. */
export interface ReportContext {
  readonly collectionId: string | null;
  readonly itemId: string | null;
  readonly handle: string | null;
}

export interface ReportProps {
  readonly id: string;
  readonly reporterId: string;
  readonly kind: ReportKind;
  /** Id del comentario, colección o ítem, o alias de la persona. */
  readonly target: string;
  readonly ownerId: string;
  readonly reason: ReportReason;
  readonly details: string | null;
  readonly label: string;
  readonly context: ReportContext;
  readonly status: ReportStatus;
  readonly createdAt: Date;
  readonly resolvedAt: Date | null;
  readonly resolvedBy: string | null;
  readonly resolutionNote: string | null;
}

const LABEL_MAX_LENGTH = 200;
const CONTROL = new RegExp(
  // eslint-disable-next-line no-control-regex
  '[\\u0000-\\u0008\\u000B-\\u001F\\u007F\\u200B-\\u200F\\u202A-\\u202E]',
  'g',
);

/** Texto libre de quien denuncia o resuelve: sin controles ni espacios sobrantes. */
export function cleanNote(raw: string | null | undefined): Result<string | null, ValidationError> {
  const text = (raw ?? '').normalize('NFC').replace(CONTROL, '').trim();
  if (text.length > REPORT_DETAILS_MAX_LENGTH) {
    return err(new ValidationError([{ path: 'details', code: 'text_too_long' }]));
  }
  return ok(text.length === 0 ? null : text);
}

/** Una denuncia: nace abierta y quien modera la cierra una sola vez. */
export class Report {
  private constructor(private readonly props: ReportProps) {}

  static create(input: {
    id: string;
    reporterId: string;
    kind: ReportKind;
    target: string;
    ownerId: string;
    reason: ReportReason;
    details: string | null | undefined;
    label: string;
    context: ReportContext;
    now: Date;
  }): Result<Report, ValidationError> {
    const details = cleanNote(input.details);
    if (!details.ok) {
      return details;
    }
    return ok(
      new Report({
        id: input.id,
        reporterId: input.reporterId,
        kind: input.kind,
        target: input.target,
        ownerId: input.ownerId,
        reason: input.reason,
        details: details.value,
        label: input.label.replace(CONTROL, '').slice(0, LABEL_MAX_LENGTH),
        context: input.context,
        status: 'open',
        createdAt: input.now,
        resolvedAt: null,
        resolvedBy: null,
        resolutionNote: null,
      }),
    );
  }

  static restore(props: ReportProps): Report {
    return new Report({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get isOpen(): boolean {
    return this.props.status === 'open';
  }

  get kind(): ReportKind {
    return this.props.kind;
  }

  get target(): string {
    return this.props.target;
  }

  /** Cierra la denuncia. Solo se puede una vez. */
  resolve(input: {
    resolution: 'dismissed' | 'actioned';
    moderatorId: string;
    note: string | null | undefined;
    now: Date;
  }): Result<Report, ValidationError> {
    const note = cleanNote(input.note);
    if (!note.ok) {
      return note;
    }
    return ok(
      new Report({
        ...this.props,
        status: input.resolution,
        resolvedAt: input.now,
        resolvedBy: input.moderatorId,
        resolutionNote: note.value,
      }),
    );
  }

  toProps(): ReportProps {
    return { ...this.props, context: { ...this.props.context } };
  }
}
