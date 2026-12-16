import type { ReportKind, ReportReason, ReportStatus } from '@gestocolecciones/contracts';
import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import type { RateLimiter } from '../../../shared-kernel/application/ports/rate-limiter.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  TooManyRequestsError,
  type ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { AuditAction } from '../domain/audit-entry.js';
import { Report } from '../domain/report.js';
import type { AuditLog } from './ports/audit-log.js';
import type {
  CommentRemover,
  People,
  PersonRef,
  ReportTargets,
} from './ports/moderation-sources.js';
import type { Cursor, ReportRepository } from './ports/report-repository.js';

export const REPORTS_PER_HOUR = 10;
const HOUR_MS = 60 * 60 * 1000;

const reportNotFound = () => new NotFoundError('report_not_found');

/** Denuncia un comentario, una colección o un ítem públicos, o a una persona (ADR 043). */
export class CreateReport {
  constructor(
    private readonly reports: ReportRepository,
    private readonly targets: ReportTargets,
    private readonly limiter: RateLimiter,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(command: {
    userId: string;
    kind: ReportKind;
    target: string;
    reason: ReportReason;
    details?: string | null;
  }): Promise<
    Result<
      { id: string },
      ValidationError | NotFoundError | ForbiddenError | ConflictError | TooManyRequestsError
    >
  > {
    const found = await this.targets.find(command.kind, command.target);
    if (!found) {
      return err(new NotFoundError('target_not_found'));
    }
    if (found.ownerId === command.userId) {
      return err(new ForbiddenError('cannot_report_own'));
    }
    const created = Report.create({
      id: this.ids.next(),
      reporterId: command.userId,
      kind: command.kind,
      target: command.target,
      ownerId: found.ownerId,
      reason: command.reason,
      details: command.details,
      label: found.label,
      context: found.context,
      now: this.clock.now(),
    });
    if (!created.ok) {
      return created;
    }
    if (await this.reports.hasOpen(command.userId, command.kind, command.target)) {
      return err(new ConflictError('already_reported'));
    }
    const decision = await this.limiter.hit(`reports:${command.userId}`, REPORTS_PER_HOUR, HOUR_MS);
    if (!decision.allowed) {
      return err(new TooManyRequestsError(Math.max(1, Math.ceil(decision.retryAfterMs / 1000))));
    }
    await this.reports.save(created.value);
    return ok({ id: created.value.id });
  }
}

export interface ReportView {
  readonly report: Report;
  readonly reporter: PersonRef | null;
  readonly owner: PersonRef | null;
  readonly resolver: PersonRef | null;
}

/** Une cada denuncia con los perfiles de quien denuncia, de quien responde y de quien resolvió. */
async function toViews(people: People, reports: readonly Report[]): Promise<ReportView[]> {
  const ids = reports.flatMap((r) => {
    const p = r.toProps();
    return [p.reporterId, p.ownerId, ...(p.resolvedBy ? [p.resolvedBy] : [])];
  });
  const byId = new Map((await people.find(ids)).map((person) => [person.userId, person]));
  return reports.map((report) => {
    const p = report.toProps();
    return {
      report,
      reporter: byId.get(p.reporterId) ?? null,
      owner: byId.get(p.ownerId) ?? null,
      resolver: p.resolvedBy ? (byId.get(p.resolvedBy) ?? null) : null,
    };
  });
}

/** Registra en el diario de auditoría cada acceso de moderación, antes de dar nada. */
class Auditor {
  constructor(
    private readonly log: AuditLog,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  record(actorId: string, action: AuditAction, reportId: string | null = null): Promise<void> {
    return this.log.record({
      id: this.ids.next(),
      actorId,
      action,
      reportId,
      createdAt: this.clock.now(),
    });
  }
}

/** La cola de moderación: denuncias por estado, las más antiguas primero. Queda auditado. */
export class ListReports {
  private readonly auditor: Auditor;

  constructor(
    private readonly reports: ReportRepository,
    private readonly people: People,
    log: AuditLog,
    ids: IdGenerator,
    clock: Clock,
  ) {
    this.auditor = new Auditor(log, ids, clock);
  }

  async execute(query: {
    moderatorId: string;
    status: ReportStatus;
    limit: number;
    after?: Cursor;
  }): Promise<{ views: ReportView[]; next: Cursor | null }> {
    await this.auditor.record(query.moderatorId, 'list_reports');
    const page = await this.reports.page(query.status, query.limit, query.after);
    return { views: await toViews(this.people, page.items), next: page.next };
  }
}

/** Una denuncia concreta. Queda auditado. */
export class GetReport {
  private readonly auditor: Auditor;

  constructor(
    private readonly reports: ReportRepository,
    private readonly people: People,
    log: AuditLog,
    ids: IdGenerator,
    clock: Clock,
  ) {
    this.auditor = new Auditor(log, ids, clock);
  }

  async execute(query: {
    moderatorId: string;
    reportId: string;
  }): Promise<Result<ReportView, NotFoundError>> {
    const report = await this.reports.findById(query.reportId);
    if (!report) {
      return err(reportNotFound());
    }
    await this.auditor.record(query.moderatorId, 'view_report', report.id);
    const [view] = await toViews(this.people, [report]);
    return view ? ok(view) : err(reportNotFound());
  }
}

/**
 * Cierra una denuncia: sin infracción (`dismissed`) o con ella (`actioned`). Si era un comentario
 * y se actúa, se retira al momento; para lo demás queda el registro de lo decidido (ADR 043).
 */
export class ResolveReport {
  private readonly auditor: Auditor;

  constructor(
    private readonly reports: ReportRepository,
    private readonly remover: CommentRemover,
    private readonly people: People,
    log: AuditLog,
    ids: IdGenerator,
    private readonly clock: Clock,
  ) {
    this.auditor = new Auditor(log, ids, clock);
  }

  async execute(command: {
    moderatorId: string;
    role: string;
    reportId: string;
    resolution: 'dismissed' | 'actioned';
    note?: string | null;
  }): Promise<Result<ReportView, NotFoundError | ConflictError | ValidationError>> {
    const report = await this.reports.findById(command.reportId);
    if (!report) {
      return err(reportNotFound());
    }
    if (!report.isOpen) {
      return err(new ConflictError('report_already_resolved'));
    }
    const resolved = report.resolve({
      resolution: command.resolution,
      moderatorId: command.moderatorId,
      note: command.note,
      now: this.clock.now(),
    });
    if (!resolved.ok) {
      return resolved;
    }
    await this.auditor.record(command.moderatorId, 'resolve_report', report.id);
    if (command.resolution === 'actioned' && report.kind === 'comment') {
      await this.remover.remove(report.target, {
        userId: command.moderatorId,
        role: command.role,
      });
    }
    await this.reports.save(resolved.value);
    const [view] = await toViews(this.people, [resolved.value]);
    return view ? ok(view) : err(reportNotFound());
  }
}

/**
 * Cuántas denuncias contra una persona confirmó la moderación (ADR 058). La reputación de
 * trading lo resta, sin publicar la cifra.
 */
export class CountConfirmedReports {
  constructor(private readonly reports: ReportRepository) {}

  execute(query: { userId: string }): Promise<number> {
    return this.reports.countActionedAgainst(query.userId);
  }
}
