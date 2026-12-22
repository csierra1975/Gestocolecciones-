import type { AdminActionRepository } from './ports/admin-action-repository.js';
import type { UserRepository } from './ports/user-repository.js';
import type { AdminAction } from '../../../shared-kernel/application/ports/admin-audit.js';
import type { UserRole } from '../domain/user.js';

/** Cuántas entradas del diario se enseñan. */
export const HISTORY_LIMIT = 50;

export interface AccessOverview {
  readonly members: readonly { readonly email: string; readonly role: UserRole }[];
  readonly history: readonly {
    readonly id: string;
    readonly action: AdminAction;
    readonly actorEmail: string | null;
    readonly targetEmail: string | null;
    readonly detail: string;
    readonly createdAt: Date;
  }[];
}

/** Quién tiene permisos y qué se ha hecho con ellos. Solo para el súper administrador. */
export class GetAccessOverview {
  constructor(
    private readonly users: UserRepository,
    private readonly actions: AdminActionRepository,
  ) {}

  async execute(): Promise<AccessOverview> {
    const members = await this.users.listByRoles(['superadmin', 'admin', 'moderator']);
    const entries = await this.actions.recent(HISTORY_LIMIT);
    const ids = new Set(entries.flatMap((e) => [e.actorId, e.targetUserId]));
    const emails = new Map<string, string>();
    for (const id of ids) {
      const user = id ? await this.users.findById(id) : null;
      if (user) emails.set(user.id, user.email.value);
    }
    return {
      members: members.map((u) => ({ email: u.email.value, role: u.role })),
      history: entries.map((e) => ({
        id: e.id,
        action: e.action,
        actorEmail: emails.get(e.actorId ?? '') ?? null,
        targetEmail: emails.get(e.targetUserId ?? '') ?? null,
        detail: e.detail,
        createdAt: e.createdAt,
      })),
    };
  }
}
