import type {
  ActivityPage,
  ActivityPageRequest,
  ActivityRepository,
} from '../application/ports/activity-repository.js';
import { ActivityEntry, type ActivityEntryProps } from '../domain/activity-entry.js';

/** Proyección en memoria con la misma semántica que la de PostgreSQL. */
export class InMemoryActivityRepository implements ActivityRepository {
  private readonly rows = new Map<string, ActivityEntryProps>();

  private sorted(): ActivityEntryProps[] {
    const key = (p: ActivityEntryProps) => `${p.occurredAt.toISOString()}|${p.id}`;
    return [...this.rows.values()].sort((a, b) => (key(a) < key(b) ? 1 : -1));
  }

  latestOfActor(actorId: string): Promise<ActivityEntry | null> {
    const found = this.sorted().find((p) => p.actorId === actorId);
    return Promise.resolve(found ? ActivityEntry.restore(found) : null);
  }

  insert(entry: ActivityEntry): Promise<void> {
    this.rows.set(entry.id, entry.toProps());
    return Promise.resolve();
  }

  update(entry: ActivityEntry): Promise<boolean> {
    const next = entry.toProps();
    if (this.rows.get(entry.id)?.itemCount !== next.itemCount - 1) return Promise.resolve(false);
    this.rows.set(entry.id, next);
    return Promise.resolve(true);
  }

  page(request: ActivityPageRequest): Promise<ActivityPage> {
    const after = request.after ? `${request.after.value}|${request.after.id}` : null;
    const matching = this.sorted()
      .filter((p) => !request.actorIds || request.actorIds.includes(p.actorId))
      .filter((p) => !after || `${p.occurredAt.toISOString()}|${p.id}` < after);
    const entries = matching.slice(0, request.limit);
    const last = matching.length > request.limit ? entries.at(-1) : undefined;
    return Promise.resolve({
      entries: entries.map((p) => ActivityEntry.restore(p)),
      next: last ? { value: last.occurredAt.toISOString(), id: last.id } : null,
    });
  }

  all(): ActivityEntryProps[] {
    return this.sorted();
  }
}
