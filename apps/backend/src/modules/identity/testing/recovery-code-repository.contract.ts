import type { RecoveryCodeRepository } from '../application/ports/recovery-code-repository.js';
import type { UserRepository } from '../application/ports/user-repository.js';
import { aUser } from './user.builder.js';

const OWNER_ID = '00000000-0000-7000-8000-0000000000aa';
const OTHER_ID = '00000000-0000-7000-8000-0000000000bb';
const now = new Date('2026-05-01T10:00:00.000Z');

/** Contrato del puerto RecoveryCodeRepository (fake y Drizzle). */
export function recoveryCodeRepositoryContract(
  name: string,
  make: () => Promise<{ codes: RecoveryCodeRepository; users: UserRepository }>,
): void {
  describe(`RecoveryCodeRepository contract: ${name}`, () => {
    let codes: RecoveryCodeRepository;

    beforeEach(async () => {
      const repositories = await make();
      codes = repositories.codes;
      await repositories.users.save(aUser().withId(OWNER_ID).build());
      await repositories.users.save(aUser().withId(OTHER_ID).withEmail('otra@example.com').build());
    });

    it('gasta cada código una vez y solo para su dueño', async () => {
      await codes.replaceAll(OWNER_ID, ['h1', 'h2'], now);

      expect(await codes.consume(OTHER_ID, 'h1', now)).toBe(false);
      expect(await codes.consume(OWNER_ID, 'h1', now)).toBe(true);
      expect(await codes.consume(OWNER_ID, 'h1', now)).toBe(false);
      expect(await codes.consume(OWNER_ID, 'nope', now)).toBe(false);
      expect(await codes.countUnused(OWNER_ID)).toBe(1);
    });

    it('una tanda nueva sustituye a la anterior y se puede borrar todo', async () => {
      await codes.replaceAll(OWNER_ID, ['h1', 'h2'], now);
      await codes.replaceAll(OWNER_ID, ['h3', 'h4', 'h5'], now);
      await codes.replaceAll(OTHER_ID, ['h1'], now);

      expect(await codes.consume(OWNER_ID, 'h1', now)).toBe(false);
      expect(await codes.countUnused(OWNER_ID)).toBe(3);

      await codes.deleteAll(OWNER_ID);
      expect(await codes.countUnused(OWNER_ID)).toBe(0);
      expect(await codes.countUnused(OTHER_ID)).toBe(1);
    });
  });
}
