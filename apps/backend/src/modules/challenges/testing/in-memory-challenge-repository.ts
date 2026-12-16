import type {
  ChallengeRepository,
  ChallengeVote,
} from '../application/ports/challenge-repository.js';
import { Challenge, type ChallengeEntryProps } from '../domain/challenge.js';

/** Fake en memoria del puerto ChallengeRepository. */
export class InMemoryChallengeRepository implements ChallengeRepository {
  private readonly challenges = new Map<string, Challenge>();
  private readonly entryRows: ChallengeEntryProps[] = [];
  private readonly votes: ChallengeVote[] = [];

  insert(challenge: Challenge): Promise<void> {
    this.challenges.set(challenge.id, Challenge.restore(challenge.toProps()));
    return Promise.resolve();
  }

  findById(id: string): Promise<Challenge | null> {
    const found = this.challenges.get(id);
    return Promise.resolve(found ? Challenge.restore(found.toProps()) : null);
  }

  list(limit: number): Promise<Challenge[]> {
    return Promise.resolve(
      [...this.challenges.values()]
        .sort(
          (a, b) =>
            b.toProps().entriesOpenAt.getTime() - a.toProps().entriesOpenAt.getTime() ||
            b.id.localeCompare(a.id),
        )
        .slice(0, limit),
    );
  }

  entryCounts(challengeIds: readonly string[]): Promise<ReadonlyMap<string, number>> {
    const counts = new Map<string, number>();
    for (const e of this.entryRows) {
      if (challengeIds.includes(e.challengeId)) {
        counts.set(e.challengeId, (counts.get(e.challengeId) ?? 0) + 1);
      }
    }
    return Promise.resolve(counts);
  }

  addEntry(entry: ChallengeEntryProps): Promise<boolean> {
    const clash = this.entryRows.some(
      (e) =>
        e.challengeId === entry.challengeId &&
        (e.userId === entry.userId || (e.kind === entry.kind && e.targetId === entry.targetId)),
    );
    if (clash) return Promise.resolve(false);
    this.entryRows.push({ ...entry });
    return Promise.resolve(true);
  }

  entries(challengeId: string): Promise<ChallengeEntryProps[]> {
    return Promise.resolve(
      this.entryRows
        .filter((e) => e.challengeId === challengeId)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
        .map((e) => ({ ...e })),
    );
  }

  addVote(vote: ChallengeVote): Promise<boolean> {
    if (this.votes.some((v) => v.challengeId === vote.challengeId && v.voterId === vote.voterId)) {
      return Promise.resolve(false);
    }
    this.votes.push({ ...vote });
    return Promise.resolve(true);
  }

  votedEntry(challengeId: string, voterId: string): Promise<string | null> {
    return Promise.resolve(
      this.votes.find((v) => v.challengeId === challengeId && v.voterId === voterId)?.entryId ??
        null,
    );
  }

  voteCounts(challengeId: string): Promise<ReadonlyMap<string, number>> {
    const counts = new Map<string, number>();
    for (const v of this.votes) {
      if (v.challengeId === challengeId) counts.set(v.entryId, (counts.get(v.entryId) ?? 0) + 1);
    }
    return Promise.resolve(counts);
  }

  pendingResults(now: Date, limit: number): Promise<Challenge[]> {
    return Promise.resolve(
      [...this.challenges.values()]
        .filter((c) => c.needsResults(now))
        .sort((a, b) => a.toProps().votingClosesAt.getTime() - b.toProps().votingClosesAt.getTime())
        .slice(0, limit),
    );
  }

  finalize(challenge: Challenge, winnerEntryIds: readonly string[]): Promise<void> {
    this.challenges.set(challenge.id, Challenge.restore(challenge.toProps()));
    for (const [i, e] of this.entryRows.entries()) {
      if (e.challengeId === challenge.id) {
        this.entryRows[i] = { ...e, winner: winnerEntryIds.includes(e.id) };
      }
    }
    return Promise.resolve();
  }

  countWins(userId: string): Promise<number> {
    return Promise.resolve(
      new Set(
        this.entryRows.filter((e) => e.userId === userId && e.winner).map((e) => e.challengeId),
      ).size,
    );
  }
}
