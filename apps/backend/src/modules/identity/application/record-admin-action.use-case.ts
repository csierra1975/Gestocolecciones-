import type {
  AdminActionRecord,
  AdminAudit,
} from '../../../shared-kernel/application/ports/admin-audit.js';
import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import type { AdminActionRepository } from './ports/admin-action-repository.js';

/** Anota una acción de administración con su momento (ADR 090). */
export class RecordAdminAction implements AdminAudit {
  constructor(
    private readonly actions: AdminActionRepository,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  record(entry: AdminActionRecord): Promise<void> {
    return this.actions.add({
      ...entry,
      targetUserId: entry.targetUserId ?? null,
      id: this.ids.next(),
      createdAt: this.clock.now(),
    });
  }
}
