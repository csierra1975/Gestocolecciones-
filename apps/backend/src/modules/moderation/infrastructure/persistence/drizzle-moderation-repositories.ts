import type { ReportKind, ReportReason, ReportStatus } from '@gestocolecciones/contracts';
import { and, asc, desc, eq, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { AuditLog } from '../../application/ports/audit-log.js';
import type { BlockRepository, BlockRow } from '../../application/ports/block-repository.js';
import type { Cursor, Page, ReportRepository } from '../../application/ports/report-repository.js';
import type { AuditAction, AuditEntry } from '../../domain/audit-entry.js';
import { Report } from '../../domain/report.js';
import {
  blocks,
  moderationAudit,
  reports,
  type AuditRow,
  type ReportRow,
} from './moderation.schema.js';

export class DrizzleReportRepository implements ReportRepository {
  constructor(private readonly db: Database) {}

  async save(report: Report): Promise<void> {
    const p = report.toProps();
    await this.db
      .insert(reports)
      .values({ ...p })
      .onConflictDoUpdate({
        target: reports.id,
        set: {
          status: p.status,
          resolvedAt: p.resolvedAt,
          resolvedBy: p.resolvedBy,
          resolutionNote: p.resolutionNote,
        },
      });
  }

  async findById(id: string): Promise<Report | null> {
    const [row] = await this.db.select().from(reports).where(eq(reports.id, id)).limit(1);
    return row ? toReport(row) : null;
  }

  async hasOpen(reporterId: string, kind: ReportKind, target: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: reports.id })
      .from(reports)
      .where(
        and(
          eq(reports.reporterId, reporterId),
          eq(reports.kind, kind),
          eq(reports.target, target),
          eq(reports.status, 'open'),
        ),
      )
      .limit(1);
    return row !== undefined;
  }

  async page(status: ReportStatus, limit: number, after?: Cursor): Promise<Page<Report>> {
    const conditions: SQL[] = [eq(reports.status, status)];
    if (after) {
      conditions.push(
        sql`(${reports.createdAt}, ${reports.id}) > (${new Date(after.value)}, ${after.id})`,
      );
    }
    const rows = await this.db
      .select()
      .from(reports)
      .where(and(...conditions))
      .orderBy(asc(reports.createdAt), asc(reports.id))
      .limit(limit + 1);
    const last = rows.length > limit ? rows[limit - 1] : undefined;
    return {
      items: rows.slice(0, limit).map(toReport),
      next: last ? { value: last.createdAt.toISOString(), id: last.id } : null,
    };
  }

  async countActionedAgainst(ownerId: string): Promise<number> {
    const [row] = await this.db
      .select({
        count: sql<number>`count(distinct (${reports.kind}, ${reports.target}))::int`,
      })
      .from(reports)
      .where(and(eq(reports.ownerId, ownerId), eq(reports.status, 'actioned')));
    return row?.count ?? 0;
  }
}

export class DrizzleBlockRepository implements BlockRepository {
  constructor(private readonly db: Database) {}

  async add(blockerId: string, blockedId: string, now: Date): Promise<boolean> {
    const inserted = await this.db
      .insert(blocks)
      .values({ blockerId, blockedId, createdAt: now })
      .onConflictDoNothing()
      .returning({ blockedId: blocks.blockedId });
    return inserted.length > 0;
  }

  async remove(blockerId: string, blockedId: string): Promise<void> {
    await this.db
      .delete(blocks)
      .where(and(eq(blocks.blockerId, blockerId), eq(blocks.blockedId, blockedId)));
  }

  async exists(blockerId: string, blockedId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ blockedId: blocks.blockedId })
      .from(blocks)
      .where(and(eq(blocks.blockerId, blockerId), eq(blocks.blockedId, blockedId)))
      .limit(1);
    return row !== undefined;
  }

  async existsEitherWay(firstId: string, secondId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ blockedId: blocks.blockedId })
      .from(blocks)
      .where(
        sql`(${blocks.blockerId} = ${firstId} and ${blocks.blockedId} = ${secondId})
          or (${blocks.blockerId} = ${secondId} and ${blocks.blockedId} = ${firstId})`,
      )
      .limit(1);
    return row !== undefined;
  }

  async page(blockerId: string, limit: number, after?: Cursor): Promise<Page<BlockRow>> {
    const conditions: SQL[] = [eq(blocks.blockerId, blockerId)];
    if (after) {
      conditions.push(
        sql`(${blocks.createdAt}, ${blocks.blockedId}) < (${new Date(after.value)}, ${after.id})`,
      );
    }
    const rows = await this.db
      .select()
      .from(blocks)
      .where(and(...conditions))
      .orderBy(desc(blocks.createdAt), desc(blocks.blockedId))
      .limit(limit + 1);
    const last = rows.length > limit ? rows[limit - 1] : undefined;
    return {
      items: rows
        .slice(0, limit)
        .map((row) => ({ blockedId: row.blockedId, createdAt: row.createdAt })),
      next: last ? { value: last.createdAt.toISOString(), id: last.blockedId } : null,
    };
  }
}

export class DrizzleAuditLog implements AuditLog {
  constructor(private readonly db: Database) {}

  async record(entry: AuditEntry): Promise<void> {
    await this.db.insert(moderationAudit).values({ ...entry });
  }

  async page(limit: number, after?: Cursor): Promise<Page<AuditEntry>> {
    const conditions: SQL[] = [];
    if (after) {
      conditions.push(
        sql`(${moderationAudit.createdAt}, ${moderationAudit.id}) < (${new Date(after.value)}, ${after.id})`,
      );
    }
    const rows = await this.db
      .select()
      .from(moderationAudit)
      .where(and(...conditions))
      .orderBy(desc(moderationAudit.createdAt), desc(moderationAudit.id))
      .limit(limit + 1);
    const last = rows.length > limit ? rows[limit - 1] : undefined;
    return {
      items: rows.slice(0, limit).map(toEntry),
      next: last ? { value: last.createdAt.toISOString(), id: last.id } : null,
    };
  }
}

function toReport(row: ReportRow): Report {
  return Report.restore({
    ...row,
    kind: row.kind as ReportKind,
    reason: row.reason as ReportReason,
    status: row.status as ReportStatus,
  });
}

function toEntry(row: AuditRow): AuditEntry {
  return { ...row, action: row.action as AuditAction };
}
