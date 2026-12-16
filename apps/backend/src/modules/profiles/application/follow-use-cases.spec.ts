import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { InMemoryBlockChecker } from '../../../shared-kernel/testing/in-memory-block-checker.js';
import { RecordingEventPublisher } from '../../../shared-kernel/testing/recording-event-publisher.js';
import { InMemoryFollowRepository } from '../testing/in-memory-follow-repository.js';
import { InMemoryProfileRepository } from '../testing/in-memory-profile-repository.js';
import {
  FollowProfile,
  GetFollowCounts,
  GetFollowStatus,
  ListFollows,
  SeverFollows,
  UnfollowProfile,
} from './follow-use-cases.js';
import { SaveMyProfile } from './profile-use-cases.js';

const ADA = 'ada';
const BOB = 'bob';
const DAN = 'dan';

async function setup() {
  const profiles = new InMemoryProfileRepository();
  const follows = new InMemoryFollowRepository(profiles);
  const clock = new FixedClock();
  const save = new SaveMyProfile(profiles, clock);
  for (const [userId, handle] of [
    [ADA, 'ada_retro'],
    [BOB, 'bob_snes'],
  ]) {
    await save.execute({
      userId: userId ?? '',
      details: { handle: handle ?? '', displayName: null, bio: null, country: null },
    });
  }
  const events = new RecordingEventPublisher();
  const blocks = new InMemoryBlockChecker();
  return {
    events,
    blocks,
    follow: new FollowProfile(profiles, follows, blocks, clock, events),
    sever: new SeverFollows(follows),
    unfollow: new UnfollowProfile(profiles, follows),
    status: new GetFollowStatus(profiles, follows),
    counts: new GetFollowCounts(follows),
    list: new ListFollows(profiles, follows),
  };
}

describe('seguir a coleccionistas', () => {
  it('anuncia solo los seguimientos nuevos, con el alias de quien sigue', async () => {
    const s = await setup();
    await s.follow.execute({ userId: BOB, handle: 'ada_retro' });
    await s.follow.execute({ userId: BOB, handle: 'ada_retro' });
    expect(s.events.published).toEqual([
      {
        type: 'FollowCreated',
        occurredAt: new Date('2026-01-01T00:00:00.000Z'),
        followerId: BOB,
        followeeId: ADA,
        followerHandle: 'bob_snes',
        followerDisplayName: null,
      },
    ]);
  });

  it('sigue por alias, lo cuenta y lo lista en las dos direcciones', async () => {
    const t = await setup();
    expect((await t.follow.execute({ userId: BOB, handle: '@ADA_RETRO' })).ok).toBe(true);
    expect(await t.status.execute({ userId: BOB, handle: 'ada_retro' })).toEqual({
      ok: true,
      value: { following: true },
    });
    expect(await t.counts.execute({ userId: ADA })).toEqual({ followers: 1, following: 0 });
    const followers = await t.list.execute({
      handle: 'ada_retro',
      direction: 'followers',
      limit: 5,
    });
    expect(followers.ok && followers.value.profiles.map((p) => p.handle)).toEqual(['bob_snes']);
    const following = await t.list.execute({
      handle: 'bob_snes',
      direction: 'following',
      limit: 5,
      after: { value: '2100-01-01T00:00:00.000Z', id: 'zzz' },
    });
    expect(following.ok && following.value.profiles.map((p) => p.handle)).toEqual(['ada_retro']);

    expect((await t.unfollow.execute({ userId: BOB, handle: 'ada_retro' })).ok).toBe(true);
    expect(await t.counts.execute({ userId: ADA })).toEqual({ followers: 0, following: 0 });
  });

  it('rechaza seguirse a sí mismo, seguir sin perfil y perfiles que no existen', async () => {
    const t = await setup();
    expect(await t.follow.execute({ userId: ADA, handle: 'ada_retro' })).toMatchObject({
      ok: false,
      error: { issues: [{ path: 'handle', code: 'cannot_follow_self' }] },
    });
    expect(await t.follow.execute({ userId: DAN, handle: 'ada_retro' })).toMatchObject({
      ok: false,
      error: { code: 'profile_required' },
    });
    for (const result of [
      await t.follow.execute({ userId: BOB, handle: 'nadie' }),
      await t.unfollow.execute({ userId: BOB, handle: 'nadie' }),
      await t.status.execute({ userId: BOB, handle: 'nadie' }),
      await t.list.execute({ handle: 'nadie', direction: 'followers', limit: 5 }),
    ]) {
      expect(result).toMatchObject({ ok: false, error: { code: 'profile_not_found' } });
    }
  });
});

describe('seguir y bloqueos (ADR 057)', () => {
  it('no se puede seguir a quien te bloqueó ni a quien bloqueaste', async () => {
    const s = await setup();
    s.blocks.block(ADA, BOB);
    const bobFollows = await s.follow.execute({ userId: BOB, handle: 'ada_retro' });
    expect(!bobFollows.ok && bobFollows.error.code).toBe('interaction_not_allowed');
    const adaFollows = await s.follow.execute({ userId: ADA, handle: 'bob_snes' });
    expect(!adaFollows.ok && adaFollows.error.code).toBe('interaction_not_allowed');
    expect(s.events.published).toEqual([]);
  });

  it('cortar seguimientos los quita en los dos sentidos', async () => {
    const s = await setup();
    await s.follow.execute({ userId: BOB, handle: 'ada_retro' });
    await s.follow.execute({ userId: ADA, handle: 'bob_snes' });
    await s.sever.execute({ firstId: ADA, secondId: BOB });
    expect(await s.counts.execute({ userId: ADA })).toMatchObject({ followers: 0, following: 0 });
    expect(await s.counts.execute({ userId: BOB })).toMatchObject({ followers: 0, following: 0 });
  });
});
