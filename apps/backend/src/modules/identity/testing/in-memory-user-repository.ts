import type { UserRepository } from '../application/ports/user-repository.js';
import type { Email } from '../domain/email.js';
import { User } from '../domain/user.js';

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

  save(user: User): Promise<boolean> {
    const owner = [...this.users.values()].find((candidate) => candidate.email.equals(user.email));
    if (owner && owner.id !== user.id) {
      return Promise.resolve(false);
    }
    this.users.set(user.id, copy(user));
    return Promise.resolve(true);
  }

  all(): User[] {
    return [...this.users.values()].map(copy);
  }
}

function copy(user: User): User {
  return User.restore(user.toSnapshot());
}
