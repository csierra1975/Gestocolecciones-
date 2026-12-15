import type { AuditEntry } from '../../domain/audit-entry.js';
import type { Cursor, Page } from './report-repository.js';

export interface AuditLog {
  record(entry: AuditEntry): Promise<void>;
  /** Del más reciente al más antiguo. */
  page(limit: number, after?: Cursor): Promise<Page<AuditEntry>>;
}

export const AUDIT_LOG = Symbol('AuditLog');
