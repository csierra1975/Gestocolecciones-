import type { AUDIT_ACTIONS } from '@gestocolecciones/contracts';

export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** Quién de moderación accedió a qué y cuándo. Solo se añade, nunca se cambia. */
export interface AuditEntry {
  readonly id: string;
  readonly actorId: string | null;
  readonly action: AuditAction;
  readonly reportId: string | null;
  readonly createdAt: Date;
}
