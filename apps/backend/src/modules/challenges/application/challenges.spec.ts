import { RecordingAdminAudit } from '../../../shared-kernel/testing/recording-admin-audit.js';
import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { InMemoryBlockChecker } from '../../../shared-kernel/testing/in-memory-block-checker.js';
import { RecordingEventPublisher } from '../../../shared-kernel/testing/recording-event-publisher.js';
import { SequentialIdGenerator } from '../../../shared-kernel/testing/sequential-id-generator.js';
import { FakeChallengePeople, FakePublicTargets } from '../testing/fakes.js';
import { InMemoryChallengeRepository } from '../testing/in-memory-challenge-repository.js';
import {
  CountChallengesWon,
  CreateChallenge,
  EnterChallenge,
  GetChallenge,
  GetMyParticipation,
  ListChallenges,
  PublishChallengeResults,
  VoteInChallenge,
} from './challenge-use-cases.js';

const ADA = 'user-ada';
const BOB = 'user-bob';
const CAT = 'user-cat';
const DAN = 'user-dan';
const NOBODY = 'user-sin-perfil';
const START = new Date('2026-06-01T10:00:00.000Z');
const hours = (n: number) => new Date(START.getTime() + n * 3600 * 1000);

/** Reloj fijo que se puede llevar a una hora concreta. */
class MovableClock extends FixedClock {
  set(date: Date): void {
    this.advance(date.getTime() - this.now().getTime());
  }
}

function fixture() {
  const challenges = new InMemoryChallengeRepository();
  const targets = new FakePublicTargets();
  const people = new FakeChallengePeople(
    [ADA, BOB, CAT, DAN].map((userId) => ({
      userId,
      handle: userId.replace('user-', ''),
      displayName: null,
    })),
  );
  const blocks = new InMemoryBlockChecker();
  const clock = new MovableClock(START);
  const events = new RecordingEventPublisher();
  const ids = new SequentialIdGenerator('id');
  for (const [owner, id] of [
    [ADA, 'col-ada'],
    [BOB, 'col-bob'],
    [CAT, 'col-cat'],
  ] as const) {
    targets.add({ kind: 'collection', id, ownerId: owner, collectionId: id, title: `De ${owner}` });
  }
  return {
    challenges,
    targets,
    blocks,
    clock,
    events,
    create: new CreateChallenge(challenges, ids, clock, new RecordingAdminAudit()),
    list: new ListChallenges(challenges, clock),
    get: new GetChallenge(challenges, targets, people, clock),
    mine: new GetMyParticipation(challenges),
    enter: new EnterChallenge(challenges, targets, people, ids, clock),
    vote: new VoteInChallenge(challenges, targets, people, blocks, clock),
    results: new PublishChallengeResults(challenges, events, clock),
    wins: new CountChallengesWon(challenges),
  };
}
type Fixture = ReturnType<typeof fixture>;

const code = (result: { ok: boolean; error?: { code: string } }) =>
  result.ok ? 'ok' : (result.error?.code ?? '?');

/** Un reto que abre inscripciones a la hora 1, vota a la 24 y cierra a la 48. */
async function aChallenge(f: Fixture): Promise<string> {
  const created = await f.create.execute({
    userId: DAN,
    title: 'La mejor colección de Mega Drive',
    theme: 'Enseña tu Mega Drive',
    entryKind: 'collection',
    entriesOpenAt: hours(1),
    votingOpensAt: hours(24),
    votingClosesAt: hours(48),
  });
  if (!created.ok) throw new Error('setup');
  return created.value.challenge.id;
}

async function withEntries(f: Fixture) {
  const challengeId = await aChallenge(f);
  f.clock.set(hours(2));
  const ids: Record<string, string> = {};
  for (const [userId, targetId] of [
    [ADA, 'col-ada'],
    [BOB, 'col-bob'],
  ] as const) {
    const entered = await f.enter.execute({ userId, challengeId, targetId });
    if (!entered.ok) throw new Error(`setup: ${entered.error.code}`);
    ids[userId] = entered.value.id;
  }
  return { challengeId, ada: ids[ADA] ?? '', bob: ids[BOB] ?? '' };
}

describe('crear y listar retos', () => {
  it('crea un reto anunciado y lo lista con su fase y sus inscripciones', async () => {
    const f = fixture();
    const id = await aChallenge(f);
    expect((await f.list.execute()).map((v) => [v.challenge.id, v.phase, v.entryCount])).toEqual([
      [id, 'upcoming', 0],
    ]);
  });

  it('rechaza fechas o textos inválidos', async () => {
    const f = fixture();
    const result = await f.create.execute({
      userId: DAN,
      title: 'ab',
      theme: '',
      entryKind: 'item',
      entriesOpenAt: hours(1),
      votingOpensAt: hours(1),
      votingClosesAt: hours(2),
    });
    expect(code(result)).toBe('validation_failed');
  });

  it('un reto que no existe es 404', async () => {
    const f = fixture();
    expect(code(await f.get.execute({ challengeId: 'nada' }))).toBe('challenge_not_found');
    expect(code(await f.mine.execute({ userId: ADA, challengeId: 'nada' }))).toBe(
      'challenge_not_found',
    );
  });
});

describe('inscripciones', () => {
  it('solo durante la fase de inscripción', async () => {
    const f = fixture();
    const challengeId = await aChallenge(f);
    expect(code(await f.enter.execute({ userId: ADA, challengeId, targetId: 'col-ada' }))).toBe(
      'challenge_not_open',
    );
    f.clock.set(hours(30));
    expect(code(await f.enter.execute({ userId: ADA, challengeId, targetId: 'col-ada' }))).toBe(
      'challenge_not_open',
    );
  });

  it('solo lo propio y público; una inscripción por persona', async () => {
    const f = fixture();
    const challengeId = await aChallenge(f);
    f.clock.set(hours(2));
    expect(code(await f.enter.execute({ userId: ADA, challengeId, targetId: 'col-bob' }))).toBe(
      'target_not_found',
    );
    expect(code(await f.enter.execute({ userId: ADA, challengeId, targetId: 'privada' }))).toBe(
      'target_not_found',
    );
    expect(code(await f.enter.execute({ userId: NOBODY, challengeId, targetId: 'col-ada' }))).toBe(
      'profile_required',
    );
    expect(code(await f.enter.execute({ userId: ADA, challengeId, targetId: 'col-ada' }))).toBe(
      'ok',
    );
    f.targets.add({
      kind: 'collection',
      id: 'col-ada-2',
      ownerId: ADA,
      collectionId: 'col-ada-2',
      title: 'Otra',
    });
    expect(code(await f.enter.execute({ userId: ADA, challengeId, targetId: 'col-ada-2' }))).toBe(
      'already_entered',
    );
    expect((await f.mine.execute({ userId: ADA, challengeId })).ok).toBe(true);
  });

  it('lo que deja de ser público desaparece del reto, sin votos hasta cerrar', async () => {
    const f = fixture();
    const { challengeId } = await withEntries(f);
    const before = await f.get.execute({ challengeId });
    expect(before.ok && before.value.entries.map((e) => [e.owner.handle, e.votes])).toEqual([
      ['ada', null],
      ['bob', null],
    ]);
    f.targets.remove('collection', 'col-bob');
    const after = await f.get.execute({ challengeId });
    expect(after.ok && after.value.entries.map((e) => e.owner.handle)).toEqual(['ada']);
  });
});

describe('votación', () => {
  it('un voto por persona, solo durante la votación y nunca a lo propio', async () => {
    const f = fixture();
    const { challengeId, ada, bob } = await withEntries(f);
    expect(code(await f.vote.execute({ userId: CAT, challengeId, entryId: ada }))).toBe(
      'voting_not_open',
    );
    f.clock.set(hours(25));
    expect(code(await f.vote.execute({ userId: ADA, challengeId, entryId: ada }))).toBe(
      'cannot_vote_own',
    );
    expect(code(await f.vote.execute({ userId: NOBODY, challengeId, entryId: ada }))).toBe(
      'profile_required',
    );
    expect(code(await f.vote.execute({ userId: CAT, challengeId, entryId: 'nada' }))).toBe(
      'entry_not_found',
    );
    expect(code(await f.vote.execute({ userId: CAT, challengeId, entryId: ada }))).toBe('ok');
    expect(code(await f.vote.execute({ userId: CAT, challengeId, entryId: bob }))).toBe(
      'already_voted',
    );
    const mine = await f.mine.execute({ userId: CAT, challengeId });
    expect(mine.ok && mine.value).toEqual({ entryId: null, votedEntryId: ada });
  });

  it('no se vota entre personas bloqueadas ni lo que dejó de ser público', async () => {
    const f = fixture();
    const { challengeId, ada, bob } = await withEntries(f);
    f.clock.set(hours(25));
    f.blocks.block(ADA, CAT);
    expect(code(await f.vote.execute({ userId: CAT, challengeId, entryId: ada }))).toBe(
      'interaction_not_allowed',
    );
    f.targets.remove('collection', 'col-bob');
    expect(code(await f.vote.execute({ userId: CAT, challengeId, entryId: bob }))).toBe(
      'entry_not_found',
    );
  });
});

describe('resultados', () => {
  it('al cerrar enseña los votos y la ganadora, la marca una vez y lo anuncia', async () => {
    const f = fixture();
    const { challengeId, ada } = await withEntries(f);
    f.clock.set(hours(25));
    await f.vote.execute({ userId: CAT, challengeId, entryId: ada });
    await f.vote.execute({ userId: DAN, challengeId, entryId: ada });
    expect(await f.results.execute()).toBe(0);

    f.clock.set(hours(48));
    const shown = await f.get.execute({ challengeId });
    expect(shown.ok && shown.value.entries.map((e) => [e.owner.handle, e.votes, e.winner])).toEqual(
      [
        ['ada', 2, true],
        ['bob', 0, false],
      ],
    );

    expect(await f.results.execute()).toBe(1);
    expect(f.events.published).toEqual([
      expect.objectContaining({ type: 'ChallengeWon', challengeId, winnerIds: [ADA] }),
    ]);
    expect(await f.results.execute()).toBe(0);
    expect(await f.wins.execute({ userId: ADA })).toBe(1);
    expect(await f.wins.execute({ userId: BOB })).toBe(0);
    const after = await f.get.execute({ challengeId });
    expect(after.ok && after.value.entries.map((e) => e.winner)).toEqual([true, false]);
  });

  it('sin votos se cierra sin ganadoras ni anuncio', async () => {
    const f = fixture();
    await withEntries(f);
    f.clock.set(hours(49));
    expect(await f.results.execute()).toBe(1);
    expect(f.events.published).toEqual([]);
  });
});
