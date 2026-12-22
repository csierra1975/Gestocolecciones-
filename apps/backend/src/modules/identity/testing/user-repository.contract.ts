import type { UserRepository } from '../application/ports/user-repository.js';
import { Email } from '../domain/email.js';
import { aUser } from './user.builder.js';

const ID_A = '00000000-0000-7000-8000-00000000000a';
const ID_B = '00000000-0000-7000-8000-00000000000b';

function email(value: string): Email {
  const result = Email.create(value);
  if (!result.ok) throw new Error('email no válido');
  return result.value;
}

/**
 * Batería de contrato del puerto UserRepository: corre contra el fake en memoria y contra
 * el repositorio Drizzle sobre PostgreSQL real, para garantizar que son intercambiables.
 */
export function userRepositoryContract(name: string, make: () => Promise<UserRepository>): void {
  describe(`UserRepository contract: ${name}`, () => {
    let repository: UserRepository;

    beforeEach(async () => {
      repository = await make();
    });

    it('guarda un usuario y lo recupera por id con todos sus datos', async () => {
      const user = aUser()
        .withId(ID_A)
        .withEmail('ada@example.com')
        .withRole('admin')
        .withLocale('en')
        .verified(new Date('2026-02-03T04:05:06.000Z'))
        .build();

      expect(await repository.save(user)).toBe(true);
      const found = await repository.findById(ID_A);

      expect(found?.toSnapshot()).toEqual(user.toSnapshot());
    });

    it('devuelve null si el usuario no existe', async () => {
      expect(await repository.findById(ID_B)).toBeNull();
      expect(await repository.findByEmail(email('nadie@example.com'))).toBeNull();
    });

    it('encuentra por email sin distinguir mayúsculas', async () => {
      await repository.save(aUser().withId(ID_A).withEmail('ada@example.com').build());

      const found = await repository.findByEmail(email('ADA@Example.com'));

      expect(found?.id).toBe(ID_A);
    });

    it('actualiza un usuario existente', async () => {
      const user = aUser().withId(ID_A).build();
      await repository.save(user);
      const changedAt = new Date('2026-03-01T00:00:00.000Z');
      user.verifyEmail(changedAt);
      user.changePassword('hashed:otra contraseña', changedAt);

      await repository.save(user);
      const found = await repository.findById(ID_A);

      expect(found?.emailVerifiedAt).toEqual(changedAt);
      expect(found?.passwordHash).toBe('hashed:otra contraseña');
      expect(found?.updatedAt).toEqual(changedAt);
    });

    it('dos cambios simultáneos sobre la misma cuenta no se pisan', async () => {
      await repository.save(aUser().withId(ID_A).build());
      const resetting = await repository.findById(ID_A);
      const promoting = await repository.findById(ID_A);
      if (!resetting || !promoting) throw new Error('setup');
      const at = new Date('2026-03-01T00:00:00.000Z');
      promoting.changeRole('moderator', at);
      await repository.save(promoting);
      resetting.changePassword('hashed:nueva', new Date('2026-03-01T00:00:01.000Z'));
      resetting.verifyEmail(new Date('2026-03-01T00:00:01.000Z'));
      await repository.save(resetting);

      const found = await repository.findById(ID_A);

      expect(found?.role).toBe('moderator');
      expect(found?.passwordHash).toBe('hashed:nueva');
      expect(found?.emailVerifiedAt).toEqual(new Date('2026-03-01T00:00:01.000Z'));
    });

    it('lista por rol, ordenado por email', async () => {
      await repository.save(
        aUser().withId(ID_A).withEmail('zoe@example.com').withRole('admin').build(),
      );
      await repository.save(aUser().withId(ID_B).withEmail('ada@example.com').build());

      expect((await repository.listByRoles(['admin'])).map((u) => u.id)).toEqual([ID_A]);
      expect((await repository.listByRoles(['admin', 'user'])).map((u) => u.id)).toEqual([
        ID_B,
        ID_A,
      ]);
      expect(await repository.listByRoles(['superadmin'])).toEqual([]);
    });

    it('no permite dos cuentas con el mismo email', async () => {
      await repository.save(aUser().withId(ID_A).withEmail('ada@example.com').build());

      const saved = await repository.save(
        aUser().withId(ID_B).withEmail('ada@example.com').build(),
      );

      expect(saved).toBe(false);
      expect(await repository.findById(ID_B)).toBeNull();
    });
  });
}
