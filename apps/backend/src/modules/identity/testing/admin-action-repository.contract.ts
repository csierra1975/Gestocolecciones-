import type { AdminActionRepository } from '../application/ports/admin-action-repository.js';

const entry = (n: number) => ({
  id: `00000000-0000-7000-8000-0000000000a${n}`,
  actorId: null,
  action: 'role_changed' as const,
  targetUserId: null,
  detail: `user -> admin ${n}`,
  createdAt: new Date(`2026-03-0${n}T00:00:00.000Z`),
});

export function adminActionRepositoryContract(
  name: string,
  make: () => Promise<AdminActionRepository>,
): void {
  describe(`AdminActionRepository contract: ${name}`, () => {
    it('devuelve las acciones de la más reciente a la más antigua, con límite', async () => {
      const repository = await make();
      await repository.add(entry(1));
      await repository.add(entry(3));
      await repository.add(entry(2));

      expect(await repository.recent(2)).toEqual([entry(3), entry(2)]);
    });
  });
}
