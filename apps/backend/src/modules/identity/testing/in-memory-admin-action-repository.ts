import type {
  AdminActionEntry,
  AdminActionRepository,
} from '../application/ports/admin-action-repository.js';

export class InMemoryAdminActionRepository implements AdminActionRepository {
  private readonly entries: AdminActionEntry[] = [];

  add(entry: AdminActionEntry): Promise<void> {
    this.entries.push({ ...entry });
    return Promise.resolve();
  }

  recent(limit: number): Promise<AdminActionEntry[]> {
    return Promise.resolve(
      [...this.entries]
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime() || b.id.localeCompare(a.id))
        .slice(0, limit),
    );
  }
}
