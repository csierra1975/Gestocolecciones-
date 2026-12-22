import type { AdminActionRecord } from '../../../../shared-kernel/application/ports/admin-audit.js';

export interface AdminActionEntry extends AdminActionRecord {
  readonly id: string;
  readonly targetUserId: string | null;
  readonly createdAt: Date;
}

/** Diario de administración: solo se añade, nunca se cambia. */
export interface AdminActionRepository {
  add(entry: AdminActionEntry): Promise<void>;
  /** Del más reciente al más antiguo. */
  recent(limit: number): Promise<AdminActionEntry[]>;
}

export const ADMIN_ACTION_REPOSITORY = Symbol('AdminActionRepository');
