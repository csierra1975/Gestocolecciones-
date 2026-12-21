import { and, desc, eq, inArray, sql, type SQL } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type {
  ActivityPage,
  ActivityPageRequest,
  ActivityRepository,
} from '../../application/ports/activity-repository.js';
import { ACTIVITY_TYPES, ActivityEntry, type ActivityType } from '../../domain/activity-entry.js';
import { activityEntries, type ActivityEntryRow } from './activity.schema.js';

/** La proyección de actividad en PostgreSQL. */
export class DrizzleActivityRepository implements ActivityRepository {
  constructor(private readonly db: Database) {}

  async latestOfActor(actorId: string): Promise<ActivityEntry | null> {
    const [row] = await this.db
      .select()
      .from(activityEntries)
      .where(eq(activityEntries.actorId, actorId))
      .orderBy(desc(activityEntries.occurredAt), desc(activityEntries.id))
      .limit(1);
    return row ? toEntry(row) : null;
  }

  async insert(entry: ActivityEntry): Promise<void> {
    await this.db.insert(activityEntries).values(toRow(entry));
  }

  async update(entry: ActivityEntry): Promise<boolean> {
    const { id, itemIds, itemCount, occurredAt } = toRow(entry);
    // Bloqueo optimista con el recuento: cada absorción suma exactamente uno.
    const updated = await this.db
      .update(activityEntries)
      .set({ itemIds, itemCount, occurredAt })
      .where(and(eq(activityEntries.id, id), eq(activityEntries.itemCount, itemCount - 1)))
      .returning({ id: activityEntries.id });
    return updated.length === 1;
  }

  async page(request: ActivityPageRequest): Promise<ActivityPage> {
    const conditions: SQL[] = [];
    if (request.actorIds) {
      if (request.actorIds.length === 0) return { entries: [], next: null };
      conditions.push(inArray(activityEntries.actorId, [...request.actorIds]));
    }
    if (request.after) {
      conditions.push(
        sql`(${activityEntries.occurredAt}, ${activityEntries.id}) < (${new Date(request.after.value)}, ${request.after.id})`,
      );
    }
    const rows = await this.db
      .select()
      .from(activityEntries)
      .where(and(...conditions))
      .orderBy(desc(activityEntries.occurredAt), desc(activityEntries.id))
      .limit(request.limit + 1);
    const entries = rows.slice(0, request.limit).map(toEntry);
    const last = rows.length > request.limit ? rows[request.limit - 1] : undefined;
    return {
      entries,
      next: last ? { value: last.occurredAt.toISOString(), id: last.id } : null,
    };
  }
}

function toRow(entry: ActivityEntry): ActivityEntryRow {
  const p = entry.toProps();
  return { ...p, itemIds: [...p.itemIds] };
}

function toEntry(row: ActivityEntryRow): ActivityEntry {
  return ActivityEntry.restore({ ...row, type: oneOfTypes(row.type) });
}

/** La restricción CHECK garantiza el valor; esto protege el tipo. */
function oneOfTypes(value: string): ActivityType {
  return (ACTIVITY_TYPES as readonly string[]).includes(value)
    ? (value as ActivityType)
    : 'item_added';
}
