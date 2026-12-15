import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { InMemoryProfileRepository } from '../testing/in-memory-profile-repository.js';
import { GetMyProfile, GetPublicProfile, SaveMyProfile } from './profile-use-cases.js';
import type { ProfileRepository } from './ports/profile-repository.js';

const ADA = 'ada';
const BOB = 'bob';
const details = (handle: string) => ({ handle, displayName: null, bio: null, country: null });

function setup(repo: ProfileRepository = new InMemoryProfileRepository()) {
  const clock = new FixedClock();
  return {
    clock,
    save: new SaveMyProfile(repo, clock),
    mine: new GetMyProfile(repo),
    byHandle: new GetPublicProfile(repo),
  };
}

describe('casos de uso del perfil', () => {
  it('crea el perfil, lo edita y se encuentra por alias', async () => {
    const t = setup();
    expect(await t.mine.execute({ userId: ADA })).toMatchObject({
      ok: false,
      error: { code: 'profile_not_found' },
    });
    const created = await t.save.execute({ userId: ADA, details: details('ada_retro') });
    expect(created.ok).toBe(true);
    t.clock.advance(1000);
    const edited = await t.save.execute({ userId: ADA, details: details('Ada_Retro') });
    expect(edited.ok && edited.value.toProps().createdAt).not.toEqual(
      edited.ok && edited.value.toProps().updatedAt,
    );
    const found = await t.byHandle.execute({ handle: '@ADA_RETRO' });
    expect(found.ok && found.value.userId).toBe(ADA);
    expect(await t.byHandle.execute({ handle: 'nadie' })).toMatchObject({ ok: false });
  });

  it('el alias de otra persona da conflicto', async () => {
    const t = setup();
    await t.save.execute({ userId: ADA, details: details('ada_retro') });
    expect(await t.save.execute({ userId: BOB, details: details('ADA_retro') })).toMatchObject({
      ok: false,
      error: { code: 'handle_taken' },
    });
    expect(await t.save.execute({ userId: BOB, details: details('x') })).toMatchObject({
      ok: false,
      error: { code: 'validation_failed' },
    });
  });

  it('si otra persona coge el alias a la vez, también da conflicto', async () => {
    const repo = new InMemoryProfileRepository();
    vi.spyOn(repo, 'save').mockResolvedValue(false);
    const t = setup(repo);
    expect(await t.save.execute({ userId: ADA, details: details('ada_retro') })).toMatchObject({
      ok: false,
      error: { code: 'handle_taken' },
    });
  });
});
