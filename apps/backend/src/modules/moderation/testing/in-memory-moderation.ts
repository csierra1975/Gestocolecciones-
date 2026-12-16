import type { ReportKind, ReportStatus } from '@gestocolecciones/contracts';
import type { AuditLog } from '../application/ports/audit-log.js';
import type { BlockRepository, BlockRow } from '../application/ports/block-repository.js';
import type { Cursor, Page, ReportRepository } from '../application/ports/report-repository.js';
import type { AuditEntry } from '../domain/audit-entry.js';
import { Report } from '../domain/report.js';

const iso = (date: Date) => date.toISOString();
const after = (value: Date, id: string, cursor?: Cursor) =>
  !cursor || iso(value) > cursor.value || (iso(value) === cursor.value && id > cursor.id);
const before = (value: Date, id: string, cursor?: Cursor) =>
  !cursor || iso(value) < cursor.value || (iso(value) === cursor.value && id < cursor.id);

/** Fake en memoria del puerto ReportRepository. */
export class InMemoryReportRepository implements ReportRepository {
  private readonly reports = new Map<string, Report>();

  save(report: Report): Promise<void> {
    this.reports.set(report.id, Report.restore(report.toProps()));
    return Promise.resolve();
  }

  findById(id: string): Promise<Report | null> {
    return Promise.resolve(this.reports.get(id) ?? null);
  }

  hasOpen(reporterId: string, kind: ReportKind, target: string): Promise<boolean> {
    return Promise.resolve(
      [...this.reports.values()].some((r) => {
        const p = r.toProps();
        return p.reporterId === reporterId && p.kind === kind && p.target === target && r.isOpen;
      }),
    );
  }

  page(status: ReportStatus, limit: number, cursor?: Cursor): Promise<Page<Report>> {
    const ordered = [...this.reports.values()]
      .map((r) => r.toProps())
      .filter((p) => p.status === status && after(p.createdAt, p.id, cursor))
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));
    const last = ordered.length > limit ? ordered[limit - 1] : undefined;
    return Promise.resolve({
      items: ordered.slice(0, limit).map((p) => Report.restore(p)),
      next: last ? { value: iso(last.createdAt), id: last.id } : null,
    });
  }

  countActionedAgainst(ownerId: string): Promise<number> {
    const targets = new Set(
      [...this.reports.values()]
        .map((r) => r.toProps())
        .filter((p) => p.ownerId === ownerId && p.status === 'actioned')
        .map((p) => `${p.kind}:${p.target}`),
    );
    return Promise.resolve(targets.size);
  }
}

/** Fake en memoria del puerto BlockRepository. */
export class InMemoryBlockRepository implements BlockRepository {
  private readonly rows = new Map<
    string,
    { blockerId: string; blockedId: string; createdAt: Date }
  >();
  private readonly key = (a: string, b: string) => `${a}>${b}`;

  add(blockerId: string, blockedId: string, now: Date): Promise<boolean> {
    const key = this.key(blockerId, blockedId);
    if (this.rows.has(key)) return Promise.resolve(false);
    this.rows.set(key, { blockerId, blockedId, createdAt: now });
    return Promise.resolve(true);
  }

  remove(blockerId: string, blockedId: string): Promise<void> {
    this.rows.delete(this.key(blockerId, blockedId));
    return Promise.resolve();
  }

  exists(blockerId: string, blockedId: string): Promise<boolean> {
    return Promise.resolve(this.rows.has(this.key(blockerId, blockedId)));
  }

  existsEitherWay(firstId: string, secondId: string): Promise<boolean> {
    return Promise.resolve(
      this.rows.has(this.key(firstId, secondId)) || this.rows.has(this.key(secondId, firstId)),
    );
  }

  page(blockerId: string, limit: number, cursor?: Cursor): Promise<Page<BlockRow>> {
    const ordered = [...this.rows.values()]
      .filter((r) => r.blockerId === blockerId && before(r.createdAt, r.blockedId, cursor))
      .sort(
        (a, b) =>
          b.createdAt.getTime() - a.createdAt.getTime() || b.blockedId.localeCompare(a.blockedId),
      );
    const last = ordered.length > limit ? ordered[limit - 1] : undefined;
    return Promise.resolve({
      items: ordered
        .slice(0, limit)
        .map((r) => ({ blockedId: r.blockedId, createdAt: r.createdAt })),
      next: last ? { value: iso(last.createdAt), id: last.blockedId } : null,
    });
  }
}

/** Fake en memoria del puerto AuditLog. */
export class InMemoryAuditLog implements AuditLog {
  private readonly entries: AuditEntry[] = [];

  record(entry: AuditEntry): Promise<void> {
    this.entries.push({ ...entry });
    return Promise.resolve();
  }

  page(limit: number, cursor?: Cursor): Promise<Page<AuditEntry>> {
    const ordered = this.entries
      .filter((e) => before(e.createdAt, e.id, cursor))
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id));
    const last = ordered.length > limit ? ordered[limit - 1] : undefined;
    return Promise.resolve({
      items: ordered.slice(0, limit),
      next: last ? { value: iso(last.createdAt), id: last.id } : null,
    });
  }

  all(): readonly AuditEntry[] {
    return this.entries;
  }
}
