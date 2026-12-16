import type { AchievementRepository } from '../application/ports/achievement-repository.js';
import { Achievement } from '../domain/achievement.js';

export const CONTRACT_ADA = '00000000-0000-7000-8000-000000000001';
export const CONTRACT_BOB = '00000000-0000-7000-8000-000000000002';
const at = (minutes: number) => new Date(Date.UTC(2026, 5, 1, 10, minutes));

/** Contrato de los logros conseguidos, para el fake y PostgreSQL. */
export function achievementRepositoryContract(
  name: string,
  setup: () => Promise<AchievementRepository>,
) {
  describe(`AchievementRepository (${name})`, () => {
    let repo: AchievementRepository;
    beforeEach(async () => {
      repo = await setup();
    });

    it('concede un logro una sola vez por persona', async () => {
      const first = Achievement.earn({ userId: CONTRACT_ADA, code: 'first_item', now: at(1) });
      expect(await repo.grant(first)).toBe(true);
      expect(
        await repo.grant(
          Achievement.earn({ userId: CONTRACT_ADA, code: 'first_item', now: at(5) }),
        ),
      ).toBe(false);
      expect(
        await repo.grant(
          Achievement.earn({ userId: CONTRACT_BOB, code: 'first_item', now: at(2) }),
        ),
      ).toBe(true);
      expect((await repo.find(CONTRACT_ADA, 'first_item'))?.toProps()).toEqual(first.toProps());
      expect(await repo.find(CONTRACT_ADA, 'first_trade')).toBeNull();
    });

    it('lista los de una persona, del más antiguo al más reciente', async () => {
      await repo.grant(Achievement.earn({ userId: CONTRACT_ADA, code: 'first_trade', now: at(3) }));
      await repo.grant(Achievement.earn({ userId: CONTRACT_ADA, code: 'first_item', now: at(1) }));
      await repo.grant(Achievement.earn({ userId: CONTRACT_BOB, code: 'critic_50', now: at(2) }));
      expect((await repo.listByUser(CONTRACT_ADA)).map((a) => a.code)).toEqual([
        'first_item',
        'first_trade',
      ]);
      expect(await repo.listByUser('00000000-0000-7000-8000-000000000009')).toEqual([]);
    });

    it('guarda si se oculta en el perfil', async () => {
      const earned = Achievement.earn({ userId: CONTRACT_ADA, code: 'first_item', now: at(1) });
      await repo.grant(earned);
      await repo.save(earned.withHidden(true));
      expect((await repo.find(CONTRACT_ADA, 'first_item'))?.isPublic).toBe(false);
      await repo.save(earned.withHidden(false));
      expect((await repo.find(CONTRACT_ADA, 'first_item'))?.isPublic).toBe(true);
    });
  });
}
