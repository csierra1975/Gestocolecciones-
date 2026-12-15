import { eq, sql } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { OutboxRepository } from '../../application/ports/outbox-repository.js';
import type { Notification } from '../../domain/notification.js';
import { retryDelayMs, type OutboxEvent } from '../../domain/outbox-event.js';
import { notifications, outboxEvents } from './notifications.schema.js';

interface ClaimedRow extends Record<string, unknown> {
  id: string;
  type: string;
  payload: unknown;
  created_at: Date;
  attempts: number;
}

export class DrizzleOutboxRepository implements OutboxRepository {
  constructor(private readonly db: Database) {}

  async enqueue(event: Omit<OutboxEvent, 'attempts'>): Promise<void> {
    await this.db.insert(outboxEvents).values({
      id: event.id,
      type: event.type,
      payload: event.payload,
      createdAt: event.createdAt,
    });
  }

  /** `FOR UPDATE SKIP LOCKED`: varios procesos pueden reclamar a la vez sin repetirse. */
  async claim(limit: number, now: Date, lockMs: number): Promise<OutboxEvent[]> {
    const lockedUntil = new Date(now.getTime() + lockMs);
    const result = await this.db.execute<ClaimedRow>(sql`
      update outbox_events set attempts = attempts + 1, locked_until = ${lockedUntil}
      where id in (
        select id from outbox_events
        where processed_at is null and failed_at is null
          and (locked_until is null or locked_until <= ${now})
        order by created_at, id
        limit ${limit}
        for update skip locked
      )
      returning id, type, payload, created_at, attempts
    `);
    return result.rows
      .map((row) => ({
        id: row.id,
        type: row.type,
        payload: row.payload,
        createdAt: new Date(row.created_at),
        attempts: row.attempts,
      }))
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
  }

  async complete(eventId: string, created: readonly Notification[], now: Date): Promise<void> {
    await this.db.transaction(async (tx) => {
      if (created.length > 0) {
        await tx
          .insert(notifications)
          .values(
            created.map((notification) => {
              const p = notification.toProps();
              return {
                id: p.id,
                recipientId: p.recipientId,
                type: p.type,
                payload: p.payload,
                outboxEventId: p.outboxEventId,
                createdAt: p.createdAt,
              };
            }),
          )
          .onConflictDoNothing();
      }
      await tx
        .update(outboxEvents)
        .set({ processedAt: now, lockedUntil: null })
        .where(eq(outboxEvents.id, eventId));
    });
  }

  async release(eventId: string, maxAttempts: number, now: Date): Promise<'retry' | 'failed'> {
    const [row] = await this.db
      .select({ attempts: outboxEvents.attempts })
      .from(outboxEvents)
      .where(eq(outboxEvents.id, eventId))
      .limit(1);
    const attempts = row?.attempts ?? maxAttempts;
    if (attempts >= maxAttempts) {
      await this.db
        .update(outboxEvents)
        .set({ failedAt: now, lockedUntil: null })
        .where(eq(outboxEvents.id, eventId));
      return 'failed';
    }
    await this.db
      .update(outboxEvents)
      .set({ lockedUntil: new Date(now.getTime() + retryDelayMs(attempts)) })
      .where(eq(outboxEvents.id, eventId));
    return 'retry';
  }
}
