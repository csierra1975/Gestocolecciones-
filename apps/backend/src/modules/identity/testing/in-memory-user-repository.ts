import type { UserRepository } from '../application/ports/user-repository.js';
import type { Email } from '../domain/email.js';
import { User, type UserRole } from '../domain/user.js';

/** Fake en memoria del puerto UserRepository. Guarda copias para imitar a la base de datos. */
export class InMemoryUserRepository implements UserRepository {
  private readonly users = new Map<string, User>();

  findById(id: string): Promise<User | null> {
    const user = this.users.get(id);
    return Promise.resolve(user ? copy(user) : null);
  }

  findByEmail(email: Email): Promise<User | null> {
    const user = [...this.users.values()].find((candidate) => candidate.email.equals(email));
    return Promise.resolve(user ? copy(user) : null);
  }

  listByRoles(roles: readonly UserRole[]): Promise<User[]> {
    return Promise.resolve(
      this.all()
        .filter((user) => roles.includes(user.role))
        .sort((a, b) => a.email.value.localeCompare(b.email.value)),
    );
  }

  save(user: User): Promise<boolean> {
    const owner = [...this.users.values()].find((candidate) => candidate.email.equals(user.email));
    if (owner && owner.id !== user.id) {
      return Promise.resolve(false);
    }
    // Como en PostgreSQL: una cuenta existente solo recibe los cambios pendientes.
    const changes = user.pullChanges();
    const stored = this.users.get(user.id);
    if (!stored) {
      this.users.set(user.id, copy(user));
      return Promise.resolve(true);
    }
    if (changes.size === 0) return Promise.resolve(true);
    const before = stored.toSnapshot();
    const after = user.toSnapshot();
    this.users.set(
      user.id,
      User.restore({
        ...before,
        ...(changes.has('role') ? { role: after.role } : {}),
        ...(changes.has('password') ? { passwordHash: after.passwordHash } : {}),
        ...(changes.has('emailVerified')
          ? { emailVerifiedAt: before.emailVerifiedAt ?? after.emailVerifiedAt }
          : {}),
        updatedAt: before.updatedAt > after.updatedAt ? before.updatedAt : after.updatedAt,
      }),
    );
    return Promise.resolve(true);
  }

  /** Solo para tests: sustituye la cuenta entera (p. ej. para desactivarla, que no tiene caso de uso). */
  replace(user: User): void {
    this.users.set(user.id, copy(user));
  }

  all(): User[] {
    return [...this.users.values()].map(copy);
  }
}

function copy(user: User): User {
  return User.restore(user.toSnapshot());
}
