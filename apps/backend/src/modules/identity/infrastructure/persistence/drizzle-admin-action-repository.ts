import { desc } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { AdminAction } from '../../../../shared-kernel/application/ports/admin-audit.js';
import type {
  AdminActionEntry,
  AdminActionRepository,
} from '../../application/ports/admin-action-repository.js';
import { adminActions } from './identity.schema.js';

export class DrizzleAdminActionRepository implements AdminActionRepository {
  constructor(private readonly db: Database) {}

  async add(entry: AdminActionEntry): Promise<void> {
    await this.db.insert(adminActions).values(entry);
  }

  async recent(limit: number): Promise<AdminActionEntry[]> {
    const rows = await this.db
      .select()
      .from(adminActions)
      .orderBy(desc(adminActions.createdAt), desc(adminActions.id))
      .limit(limit);
    return rows.map((row) => ({ ...row, action: row.action as AdminAction }));
  }
}
