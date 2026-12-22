/** Acciones de administración que quedan registradas (ADR 090). */
export type AdminAction =
  'role_changed' | 'news_source_added' | 'news_source_removed' | 'challenge_created';

export interface AdminActionRecord {
  /** `null` cuando la acción se hizo con el comando del servidor. */
  readonly actorId: string | null;
  readonly action: AdminAction;
  readonly targetUserId?: string | null;
  readonly detail: string;
}

/** Puerto para dejar constancia de lo que hace la administración. */
export interface AdminAudit {
  record(entry: AdminActionRecord): Promise<void>;
}

export const ADMIN_AUDIT = Symbol('AdminAudit');
