import type { ProfileRepository } from '../application/ports/profile-repository.js';
import { Profile } from '../domain/profile.js';

export const ADA = '00000000-0000-7000-8000-000000000001';
export const BOB = '00000000-0000-7000-8000-000000000002';
const NOW = new Date('2026-03-01T10:00:00.000Z');

const aProfile = (userId: string, handle: string): Profile => {
  const created = Profile.create({
    userId,
    details: { handle, displayName: 'Ada', bio: 'Coleccionista', country: 'ES' },
    now: NOW,
  });
  if (!created.ok) throw new Error('perfil no válido');
  return created.value;
};

/** Contrato de ProfileRepository, para el fake y PostgreSQL. Necesita los usuarios ADA y BOB. */
export function profileRepositoryContract(name: string, setup: () => Promise<ProfileRepository>) {
  describe(`ProfileRepository (${name})`, () => {
    let repo: ProfileRepository;

    beforeEach(async () => {
      repo = await setup();
    });

    it('guarda el perfil y lo encuentra por persona y por alias sin distinguir mayúsculas', async () => {
      const profile = aProfile(ADA, 'ada_retro');
      expect(await repo.save(profile)).toBe(true);
      expect((await repo.findByUserId(ADA))?.toProps()).toEqual(profile.toProps());
      expect((await repo.findByHandle('ADA_RETRO'))?.userId).toBe(ADA);
      expect(await repo.findByHandle('nadie')).toBeNull();
      expect(await repo.findByUserId(BOB)).toBeNull();
      expect((await repo.findByUserIds([ADA, BOB])).map((p) => p.userId)).toEqual([ADA]);
      expect(await repo.findByUserIds([])).toEqual([]);
    });

    it('guarda los cambios y libera el alias anterior', async () => {
      await repo.save(aProfile(ADA, 'ada_retro'));
      const current = await repo.findByUserId(ADA);
      const edited = current?.edit(
        { handle: 'ada_nueva', displayName: null, bio: null, country: null },
        new Date('2026-03-02T10:00:00.000Z'),
      );
      if (!edited?.ok) throw new Error('debería editarse');
      expect(await repo.save(edited.value)).toBe(true);
      expect((await repo.findByUserId(ADA))?.toProps()).toEqual(edited.value.toProps());
      expect(await repo.findByHandle('ada_retro')).toBeNull();
      expect(await repo.save(aProfile(BOB, 'ada_retro'))).toBe(true);
    });

    it('no deja que dos personas tengan el mismo alias', async () => {
      await repo.save(aProfile(ADA, 'ada_retro'));
      expect(await repo.save(aProfile(BOB, 'ada_retro'))).toBe(false);
      expect(await repo.findByUserId(BOB)).toBeNull();
    });
  });
}
