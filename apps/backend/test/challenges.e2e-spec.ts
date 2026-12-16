import {
  challengeDetailSchema,
  challengeListSchema,
  challengeSummarySchema,
  collectionSchema,
  myAchievementListSchema,
  myChallengeParticipationSchema,
  problemDetailsSchema,
} from '@gestocolecciones/contracts';
import { Challenge } from '../src/modules/challenges/domain/challenge.js';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

type Auth = { authorization: string };

const ADA_ID = '00000000-0000-7000-8000-000000000001';
const BOB_ID = '00000000-0000-7000-8000-000000000002';
const CAROL_ID = '00000000-0000-7000-8000-000000000003';
const MOD_ID = '00000000-0000-7000-8000-000000000009';
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

describe('Retos y eventos (e2e)', () => {
  let t: TestApp;
  let ada: Auth;
  let bob: Auth;
  let carol: Auth;
  let mod: Auth;

  const api = (
    method: 'GET' | 'POST' | 'PATCH' | 'PUT',
    url: string,
    headers?: Auth,
    payload?: object,
  ) =>
    t.app.inject({
      method,
      url: `/api/v1${url}`,
      ...(headers ? { headers } : {}),
      ...(payload ? { payload } : {}),
    });

  const publicCollection = async (headers: Auth, name: string) => {
    const collection = collectionSchema.parse(
      (await api('POST', '/collections', headers, { typeId: 'videogames', name })).json(),
    );
    expect(
      (await api('PATCH', `/collections/${collection.id}`, headers, { visibility: 'public' }))
        .statusCode,
    ).toBe(200);
    return collection.id;
  };

  const createChallenge = async () => {
    const now = Date.now();
    const res = await api('POST', '/challenges', mod, {
      title: 'Mi estantería retro',
      theme: 'Enseña tu colección de clásicos.',
      entryKind: 'collection',
      entriesOpenAt: new Date(now - HOUR_MS).toISOString(),
      votingOpensAt: new Date(now + DAY_MS).toISOString(),
      votingClosesAt: new Date(now + 2 * DAY_MS).toISOString(),
    });
    expect(res.statusCode).toBe(201);
    return challengeSummarySchema.parse(res.json());
  };

  /** Desplaza las fechas del reto como si hubiera pasado el tiempo. */
  const shift = async (id: string, ms: number) => {
    const challenge = await t.challenges.findById(id);
    if (!challenge) throw new Error('falta el reto');
    const p = challenge.toProps();
    await t.challenges.insert(
      Challenge.restore({
        ...p,
        entriesOpenAt: new Date(p.entriesOpenAt.getTime() - ms),
        votingOpensAt: new Date(p.votingOpensAt.getTime() - ms),
        votingClosesAt: new Date(p.votingClosesAt.getTime() - ms),
      }),
    );
  };

  const detail = async (id: string) =>
    challengeDetailSchema.parse((await api('GET', `/challenges/${id}`)).json());

  beforeEach(async () => {
    t = await createTestApp();
    ada = await signInAs(t, { id: ADA_ID, email: 'ada@example.com' });
    bob = await signInAs(t, { id: BOB_ID, email: 'bob@example.com' });
    carol = await signInAs(t, { id: CAROL_ID, email: 'carol@example.com' });
    mod = await signInAs(t, { id: MOD_ID, email: 'mod@example.com', role: 'moderator' });
    for (const [headers, handle] of [
      [ada, 'ada'],
      [bob, 'bob'],
      [carol, 'carol'],
    ] as const) {
      await api('PUT', '/me/profile', headers, {
        handle,
        displayName: null,
        bio: null,
        country: null,
      });
    }
  });

  afterEach(async () => {
    await t.close();
  });

  it('solo moderación crea retos y cualquiera los ve sin cuenta', async () => {
    const payload = {
      title: 'Reto',
      theme: 'Tema',
      entryKind: 'item',
      entriesOpenAt: new Date(Date.now() + HOUR_MS).toISOString(),
      votingOpensAt: new Date(Date.now() + DAY_MS).toISOString(),
      votingClosesAt: new Date(Date.now() + 2 * DAY_MS).toISOString(),
    };
    expect((await api('POST', '/challenges', undefined, payload)).statusCode).toBe(401);
    expect((await api('POST', '/challenges', ada, payload)).statusCode).toBe(403);
    expect((await api('POST', '/challenges', mod, payload)).statusCode).toBe(201);

    const list = challengeListSchema.parse((await api('GET', '/challenges')).json()).items;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ title: 'Reto', phase: 'upcoming', entryCount: 0 });
  });

  it('rechaza fechas incoherentes', async () => {
    const res = await api('POST', '/challenges', mod, {
      title: 'Reto',
      theme: 'Tema',
      entryKind: 'item',
      entriesOpenAt: new Date(Date.now() + DAY_MS).toISOString(),
      votingOpensAt: new Date(Date.now() + HOUR_MS).toISOString(),
      votingClosesAt: new Date(Date.now() + 2 * DAY_MS).toISOString(),
    });
    expect(res.statusCode).toBe(400);
  });

  it('inscribe, vota y da el resultado, que concede la insignia', async () => {
    const challenge = await createChallenge();
    const adaCollection = await publicCollection(ada, 'Retro de Ada');
    const bobCollection = await publicCollection(bob, 'Retro de Bob');

    const adaEntry = await api('POST', `/challenges/${challenge.id}/entries`, ada, {
      targetId: adaCollection,
    });
    expect(adaEntry.statusCode).toBe(201);
    const adaEntryId = adaEntry.json<{ id: string }>().id;
    expect(
      (await api('POST', `/challenges/${challenge.id}/entries`, bob, { targetId: bobCollection }))
        .statusCode,
    ).toBe(201);

    // Una inscripción por persona, y nada ajeno.
    const again = await api('POST', `/challenges/${challenge.id}/entries`, ada, {
      targetId: adaCollection,
    });
    expect(again.statusCode).toBe(409);
    expect(problemDetailsSchema.parse(again.json()).code).toBe('already_entered');
    const foreign = await api('POST', `/challenges/${challenge.id}/entries`, carol, {
      targetId: adaCollection,
    });
    expect(foreign.statusCode).toBe(404);

    // Aún no se vota.
    const early = await api('POST', `/challenges/${challenge.id}/votes`, carol, {
      entryId: adaEntryId,
    });
    expect(early.statusCode).toBe(409);
    expect(problemDetailsSchema.parse(early.json()).code).toBe('voting_not_open');

    await shift(challenge.id, DAY_MS + HOUR_MS);
    expect((await detail(challenge.id)).phase).toBe('voting');

    const own = await api('POST', `/challenges/${challenge.id}/votes`, ada, {
      entryId: adaEntryId,
    });
    expect(problemDetailsSchema.parse(own.json()).code).toBe('cannot_vote_own');
    expect(
      (await api('POST', `/challenges/${challenge.id}/votes`, carol, { entryId: adaEntryId }))
        .statusCode,
    ).toBe(204);
    const twice = await api('POST', `/challenges/${challenge.id}/votes`, carol, {
      entryId: adaEntryId,
    });
    expect(problemDetailsSchema.parse(twice.json()).code).toBe('already_voted');
    expect(
      (await api('POST', `/challenges/${challenge.id}/votes`, bob, { entryId: adaEntryId }))
        .statusCode,
    ).toBe(204);

    // Los votos no se enseñan hasta el cierre.
    expect((await detail(challenge.id)).entries.every((e) => e.votes === null)).toBe(true);
    expect(
      myChallengeParticipationSchema.parse(
        (await api('GET', `/challenges/${challenge.id}/me`, carol)).json(),
      ),
    ).toEqual({ entryId: null, votedEntryId: adaEntryId });

    await shift(challenge.id, DAY_MS);
    expect(await t.publishChallengeResults()).toBe(1);
    expect(await t.publishChallengeResults()).toBe(0);

    const closed = await detail(challenge.id);
    expect(closed.phase).toBe('closed');
    const winner = closed.entries.find((e) => e.winner);
    expect(winner).toMatchObject({ id: adaEntryId, votes: 2, owner: { handle: 'ada' } });

    const achievements = myAchievementListSchema.parse(
      (await api('GET', '/me/achievements', ada)).json(),
    ).items;
    expect(achievements.find((a) => a.code === 'challenge_winner')?.earnedAt).not.toBeNull();
  });

  it('lo que deja de ser público deja de verse en el reto', async () => {
    const challenge = await createChallenge();
    const adaCollection = await publicCollection(ada, 'Retro de Ada');
    await api('POST', `/challenges/${challenge.id}/entries`, ada, { targetId: adaCollection });
    expect((await detail(challenge.id)).entries).toHaveLength(1);

    await api('PATCH', `/collections/${adaCollection}`, ada, { visibility: 'private' });
    expect((await detail(challenge.id)).entries).toEqual([]);
  });

  it('participar exige sesión y un reto que exista', async () => {
    const id = '00000000-0000-7000-8000-0000000000aa';
    expect((await api('GET', `/challenges/${id}/me`)).statusCode).toBe(401);
    expect((await api('GET', `/challenges/${id}`)).statusCode).toBe(404);
    expect((await api('GET', `/challenges/${id}/me`, ada)).statusCode).toBe(404);
    expect((await api('GET', '/challenges/no-uuid')).statusCode).toBe(404);
  });
});
