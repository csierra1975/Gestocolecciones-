import { inject, Injectable } from '@angular/core';
import type { Observable } from 'rxjs';
import type { AuditPage } from '../api/generated/models/audit-page';
import type { BlockStatus } from '../api/generated/models/block-status';
import type { BlockedPage } from '../api/generated/models/blocked-page';
import type { Report } from '../api/generated/models/report';
import type { ReportPage } from '../api/generated/models/report-page';
import { ModerationService } from '../api/generated/services/moderation.service';

export type { AuditPage, BlockStatus, BlockedPage, Report, ReportPage };
export type ReportKind = Parameters<ModerationService['createReport']>[0]['body']['kind'];
export type ReportReason = Parameters<ModerationService['createReport']>[0]['body']['reason'];
export type ReportStatus = NonNullable<Parameters<ModerationService['listReports']>[0]>['status'];
export const REPORT_REASONS: readonly ReportReason[] = [
  'spam',
  'harassment',
  'inappropriate',
  'illegal',
  'other',
];
export const REPORT_DETAILS_MAX_LENGTH = 500;
export const MODERATION_PAGE_SIZE = 20;

/** Denuncias, bloqueos y cola de moderación sobre el cliente generado. */
@Injectable({ providedIn: 'root' })
export class ModerationApi {
  private readonly moderation = inject(ModerationService);

  report(
    kind: ReportKind,
    target: string,
    reason: ReportReason,
    details: string | null,
  ): Observable<{ id: string }> {
    return this.moderation.createReport({ body: { kind, target, reason, details } });
  }

  queue(status: NonNullable<ReportStatus>, cursor?: string): Observable<ReportPage> {
    return this.moderation.listReports({
      status,
      limit: MODERATION_PAGE_SIZE,
      ...(cursor ? { cursor } : {}),
    });
  }

  resolve(
    id: string,
    resolution: 'dismissed' | 'actioned',
    note: string | null,
  ): Observable<Report> {
    return this.moderation.resolveReport({ id, body: { resolution, note } });
  }

  audit(cursor?: string): Observable<AuditPage> {
    return this.moderation.listModerationAudit({ ...(cursor ? { cursor } : {}) });
  }

  blockStatus(handle: string): Observable<BlockStatus> {
    return this.moderation.getBlockStatus({ handle });
  }

  block(handle: string): Observable<void> {
    return this.moderation.blockProfile({ handle });
  }

  unblock(handle: string): Observable<void> {
    return this.moderation.unblockProfile({ handle });
  }

  blocks(cursor?: string): Observable<BlockedPage> {
    return this.moderation.listBlocks({ ...(cursor ? { cursor } : {}) });
  }
}
