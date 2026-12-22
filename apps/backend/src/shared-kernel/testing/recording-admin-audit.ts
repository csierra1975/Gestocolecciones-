import type { AdminActionRecord, AdminAudit } from '../application/ports/admin-audit.js';

export class RecordingAdminAudit implements AdminAudit {
  readonly entries: AdminActionRecord[] = [];

  record(entry: AdminActionRecord): Promise<void> {
    this.entries.push(entry);
    return Promise.resolve();
  }
}
