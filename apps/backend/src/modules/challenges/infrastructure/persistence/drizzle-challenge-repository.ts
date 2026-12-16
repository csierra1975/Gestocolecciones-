import type { ChallengeEntryKind } from '@gestocolecciones/contracts';
import { and, asc, count, desc, eq, inArray, isNull, lte, sql } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type {
  ChallengeRepository,
  ChallengeVote,
} from '../../application/ports/challenge-repository.js';
import { Challenge, type ChallengeEntryProps } from '../../domain/challenge.js';
import {
  challengeEntries,
  challenges,
  challengeVotes,
  type ChallengeEntryRow,
  type ChallengeRow,
} from './challenges.schema.js';

const kindOf = (value: string): ChallengeEntryKind => (value === 'item' ? 'item' : 'collection');

const toChallenge = (row: ChallengeRow): Challenge =>
  Challenge.restore({
    id: row.id,
    title: row.title,
    theme: row.theme,
    entryKind: kindOf(row.entryKind),
    entriesOpenAt: row.entriesOpenAt,
    votingOpensAt: row.votingOpensAt,
    votingClosesAt: row.votingClosesAt,
    createdBy: row.createdBy ?? '',
    createdAt: row.createdAt,
    finalizedAt: row.finalizedAt,
  });

const toEntry = (row: ChallengeEntryRow): ChallengeEntryProps => ({
  id: row.id,
  challengeId: row.challengeId,
  userId: row.userId,
  kind: kindOf(row.kind),
  targetId: row.targetId,
  createdAt: row.createdAt,
  winner: row.winner,
});

export class DrizzleChallengeRepository implements ChallengeRepository {
  constructor(private readonly db: Database) {}

  async insert(challenge: Challenge): Promise<void> {
    const p = challenge.toProps();
    await this.db.insert(challenges).values({ ...p, createdBy: p.createdBy || null });
  }

  async findById(id: string): Promise<Challenge | null> {
    const [row] = await this.db.select().from(challenges).where(eq(challenges.id, id)).limit(1);
    return row ? toChallenge(row) : null;
  }

  async list(limit: number): Promise<Challenge[]> {
    const rows = await this.db
      .select()
      .from(challenges)
      .orderBy(desc(challenges.entriesOpenAt), desc(challenges.id))
      .limit(limit);
    return rows.map(toChallenge);
  }

  async entryCounts(challengeIds: readonly string[]): Promise<ReadonlyMap<string, number>> {
    if (challengeIds.length === 0) return new Map();
    const rows = await this.db
      .select({ challengeId: challengeEntries.challengeId, total: count() })
      .from(challengeEntries)
      .where(inArray(challengeEntries.challengeId, [...challengeIds]))
      .groupBy(challengeEntries.challengeId);
    return new Map(rows.map((r) => [r.challengeId, r.total]));
  }

  async addEntry(entry: ChallengeEntryProps): Promise<boolean> {
    const inserted = await this.db
      .insert(challengeEntries)
      .values({ ...entry })
      .onConflictDoNothing()
      .returning({ id: challengeEntries.id });
    return inserted.length > 0;
  }

  async entries(challengeId: string): Promise<ChallengeEntryProps[]> {
    const rows = await this.db
      .select()
      .from(challengeEntries)
      .where(eq(challengeEntries.challengeId, challengeId))
      .orderBy(asc(challengeEntries.createdAt), asc(challengeEntries.id));
    return rows.map(toEntry);
  }

  async addVote(vote: ChallengeVote): Promise<boolean> {
    const inserted = await this.db
      .insert(challengeVotes)
      .values({ ...vote })
      .onConflictDoNothing()
      .returning({ voterId: challengeVotes.voterId });
    return inserted.length > 0;
  }

  async votedEntry(challengeId: string, voterId: string): Promise<string | null> {
    const [row] = await this.db
      .select({ entryId: challengeVotes.entryId })
      .from(challengeVotes)
      .where(and(eq(challengeVotes.challengeId, challengeId), eq(challengeVotes.voterId, voterId)))
      .limit(1);
    return row?.entryId ?? null;
  }

  async voteCounts(challengeId: string): Promise<ReadonlyMap<string, number>> {
    const rows = await this.db
      .select({ entryId: challengeVotes.entryId, total: count() })
      .from(challengeVotes)
      .where(eq(challengeVotes.challengeId, challengeId))
      .groupBy(challengeVotes.entryId);
    return new Map(rows.map((r) => [r.entryId, r.total]));
  }

  async pendingResults(now: Date, limit: number): Promise<Challenge[]> {
    const rows = await this.db
      .select()
      .from(challenges)
      .where(and(isNull(challenges.finalizedAt), lte(challenges.votingClosesAt, now)))
      .orderBy(asc(challenges.votingClosesAt))
      .limit(limit);
    return rows.map(toChallenge);
  }

  async finalize(challenge: Challenge, winnerEntryIds: readonly string[]): Promise<void> {
    const p = challenge.toProps();
    await this.db.transaction(async (tx) => {
      if (winnerEntryIds.length > 0) {
        await tx
          .update(challengeEntries)
          .set({ winner: true })
          .where(
            and(
              eq(challengeEntries.challengeId, p.id),
              inArray(challengeEntries.id, [...winnerEntryIds]),
            ),
          );
      }
      await tx
        .update(challenges)
        .set({ finalizedAt: p.finalizedAt })
        .where(eq(challenges.id, p.id));
    });
  }

  async countWins(userId: string): Promise<number> {
    const [row] = await this.db
      .select({ total: sql<number>`count(distinct ${challengeEntries.challengeId})::int` })
      .from(challengeEntries)
      .where(and(eq(challengeEntries.userId, userId), eq(challengeEntries.winner, true)));
    return row?.total ?? 0;
  }
}
