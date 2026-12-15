import type { FollowRepository } from '../application/ports/follow-repository.js';
import type { ProfileRepository } from '../application/ports/profile-repository.js';
import { Profile } from '../domain/profile.js';

/** Personas que deben existir como usuarios en la base de datos del contrato. */
export const FOLLOW_USERS = [
  '00000000-0000-7000-8000-000000000001',
  '00000000-0000-7000-8000-000000000002',
  '00000000-0000-7000-8000-000000000003',
  '00000000-0000-7000-8000-000000000004',
] as const;
const [ADA, BOB, CAROL, DAN] = FOLLOW_USERS;
const day = (n: number) => new Date(Date.UTC(2026, 2, n));

/** Contrato de FollowRepository, para el fake y PostgreSQL. */
export function followRepositoryContract(
  name: string,
  setup: () => Promise<{ profiles: ProfileRepository; follows: FollowRepository }>,
) {
  describe(`FollowRepository (${name})`, () => {
    let follows: FollowRepository;

    beforeEach(async () => {
      const ctx = await setup();
      follows = ctx.follows;
      for (const [userId, handle] of [
        [ADA, 'ada'],
        [BOB, 'bob'],
        [CAROL, 'carol'],
        [DAN, 'dan'],
      ] as const) {
        const profile = Profile.create({
          userId,
          details: { handle, displayName: null, bio: null, country: null },
          now: day(1),
        });
        if (!profile.ok) throw new Error('setup');
        await ctx.profiles.save(profile.value);
      }
    });

    it('sigue de forma idempotente, cuenta y deja de seguir', async () => {
      expect(await follows.add(BOB, ADA, day(2))).toBe(true);
      expect(await follows.add(BOB, ADA, day(3))).toBe(false);
      await follows.add(CAROL, ADA, day(4));
      await follows.add(ADA, BOB, day(5));
      expect(await follows.isFollowing(BOB, ADA)).toBe(true);
      expect(await follows.isFollowing(ADA, CAROL)).toBe(false);
      expect(await follows.counts(ADA)).toEqual({ followers: 2, following: 1 });

      await follows.remove(BOB, ADA);
      await follows.remove(BOB, ADA);
      expect(await follows.isFollowing(BOB, ADA)).toBe(false);
      expect(await follows.counts(ADA)).toEqual({ followers: 1, following: 1 });
      expect(await follows.counts(DAN)).toEqual({ followers: 0, following: 0 });
      expect([...(await follows.followeeIds(CAROL))]).toEqual([ADA]);
      expect(await follows.followeeIds(DAN)).toEqual([]);
    });

    it('lista seguidores y seguidos del más reciente al más antiguo, por páginas', async () => {
      await follows.add(BOB, ADA, day(2));
      await follows.add(CAROL, ADA, day(3));
      await follows.add(DAN, ADA, day(4));
      await follows.add(ADA, CAROL, day(5));

      const first = await follows.followers(ADA, { limit: 2 });
      expect(first.profiles.map((p) => p.handle)).toEqual(['dan', 'carol']);
      expect(first.next).toEqual({ value: day(3).toISOString(), id: CAROL });
      const second = await follows.followers(ADA, { limit: 2, after: first.next ?? undefined });
      expect(second.profiles.map((p) => p.handle)).toEqual(['bob']);
      expect(second.next).toBeNull();

      const following = await follows.following(ADA, { limit: 10 });
      expect(following.profiles.map((p) => p.handle)).toEqual(['carol']);
      expect((await follows.followers(DAN, { limit: 10 })).profiles).toEqual([]);
    });
  });
}
