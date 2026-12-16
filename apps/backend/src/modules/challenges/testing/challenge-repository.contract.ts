import type { ChallengeRepository } from '../application/ports/challenge-repository.js';
import { Challenge, type ChallengeEntryProps } from '../domain/challenge.js';

export const CONTRACT_ADA = '00000000-0000-7000-8000-000000000001';
export const CONTRACT_BOB = '00000000-0000-7000-8000-000000000002';
export const CONTRACT_CAT = '00000000-0000-7000-8000-000000000003';
export const CONTRACT_TARGETS = [
  '00000000-0000-7000-8000-0000000c0001',
  '00000000-0000-7000-8000-0000000c0002',
  '00000000-0000-7000-8000-0000000c0003',
] as const;
const challengeId = (n: number) => `00000000-0000-7000-8000-0000000d000${String(n)}`;
const entryId = (n: number) => `00000000-0000-7000-8000-0000000e000${String(n)}`;
const NOW = new Date(Date.UTC(2026, 5, 1, 10));
const hours = (n: number) => new Date(NOW.getTime() + n * 3600 * 1000);

const aChallenge = (n: number, openAt = hours(n)) => {
  const created = Challenge.create({
    id: challengeId(n),
    title: `Reto ${String(n)}`,
    theme: 'Tema',
    entryKind: 'collection',
    entriesOpenAt: openAt,
    votingOpensAt: hours(n + 24),
    votingClosesAt: hours(n + 48),
    createdBy: CONTRACT_ADA,
    now: NOW,
  });
  if (!created.ok) throw new Error('reto de prueba inválido');
  return created.value;
};

const anEntry = (
  n: number,
  userId: string,
  target: string,
  challenge = 1,
): ChallengeEntryProps => ({
  id: entryId(n),
  challengeId: challengeId(challenge),
  userId,
  kind: 'collection',
  targetId: target,
  createdAt: hours(n),
  winner: false,
});

/** Contrato de los retos, inscripciones y votos, para el fake y PostgreSQL. */
export function challengeRepositoryContract(
  name: string,
  setup: () => Promise<ChallengeRepository>,
) {
  describe(`ChallengeRepository (${name})`, () => {
    let repo: ChallengeRepository;
    beforeEach(async () => {
      repo = await setup();
    });

    it('guarda, encuentra y lista los retos, los más recientes primero', async () => {
      await repo.insert(aChallenge(1));
      await repo.insert(aChallenge(2));
      expect((await repo.findById(challengeId(1)))?.toProps()).toEqual(aChallenge(1).toProps());
      expect(await repo.findById(challengeId(9))).toBeNull();
      expect((await repo.list(10)).map((c) => c.id)).toEqual([challengeId(2), challengeId(1)]);
      expect((await repo.list(1)).map((c) => c.id)).toEqual([challengeId(2)]);
    });

    it('una inscripción por persona y por cosa inscrita en cada reto', async () => {
      await repo.insert(aChallenge(1));
      await repo.insert(aChallenge(2));
      const [first, second] = CONTRACT_TARGETS;
      expect(await repo.addEntry(anEntry(1, CONTRACT_ADA, first))).toBe(true);
      expect(await repo.addEntry(anEntry(2, CONTRACT_ADA, second))).toBe(false);
      expect(await repo.addEntry(anEntry(3, CONTRACT_BOB, first))).toBe(false);
      expect(await repo.addEntry(anEntry(4, CONTRACT_BOB, second))).toBe(true);
      expect(await repo.addEntry(anEntry(5, CONTRACT_ADA, first, 2))).toBe(true);
      expect((await repo.entries(challengeId(1))).map((e) => e.id)).toEqual([
        entryId(1),
        entryId(4),
      ]);
      expect(await repo.entryCounts([challengeId(1), challengeId(2), challengeId(3)])).toEqual(
        new Map([
          [challengeId(1), 2],
          [challengeId(2), 1],
        ]),
      );
      expect(await repo.entryCounts([])).toEqual(new Map());
    });

    it('un voto por persona y reto, y los cuenta por inscripción', async () => {
      await repo.insert(aChallenge(1));
      const [first, second] = CONTRACT_TARGETS;
      await repo.addEntry(anEntry(1, CONTRACT_ADA, first));
      await repo.addEntry(anEntry(2, CONTRACT_BOB, second));
      const vote = (voterId: string, entry: number) =>
        repo.addVote({
          challengeId: challengeId(1),
          voterId,
          entryId: entryId(entry),
          createdAt: NOW,
        });
      expect(await vote(CONTRACT_CAT, 1)).toBe(true);
      expect(await vote(CONTRACT_CAT, 2)).toBe(false);
      expect(await vote(CONTRACT_BOB, 1)).toBe(true);
      expect(await repo.votedEntry(challengeId(1), CONTRACT_CAT)).toBe(entryId(1));
      expect(await repo.votedEntry(challengeId(1), CONTRACT_ADA)).toBeNull();
      expect(await repo.voteCounts(challengeId(1))).toEqual(new Map([[entryId(1), 2]]));
    });

    it('da los resultados una vez y cuenta las victorias', async () => {
      await repo.insert(aChallenge(1));
      const [first, second] = CONTRACT_TARGETS;
      await repo.addEntry(anEntry(1, CONTRACT_ADA, first));
      await repo.addEntry(anEntry(2, CONTRACT_BOB, second));
      expect(await repo.pendingResults(hours(10), 10)).toEqual([]);
      const due = await repo.pendingResults(hours(100), 10);
      expect(due.map((c) => c.id)).toEqual([challengeId(1)]);
      const [challenge] = due;
      if (!challenge) throw new Error('setup');
      await repo.finalize(challenge.finalize(hours(100)), [entryId(1)]);
      expect(await repo.pendingResults(hours(101), 10)).toEqual([]);
      expect((await repo.entries(challengeId(1))).map((e) => e.winner)).toEqual([true, false]);
      expect(await repo.countWins(CONTRACT_ADA)).toBe(1);
      expect(await repo.countWins(CONTRACT_BOB)).toBe(0);
    });
  });
}
