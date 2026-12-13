import { eq } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import { isUniqueViolation } from '../../../../infrastructure/database/pg-errors.js';
import type { UserRepository } from '../../application/ports/user-repository.js';
import type { Email } from '../../domain/email.js';
import type { User } from '../../domain/user.js';
import { users } from './identity.schema.js';
import { toDomainUser, toUserRow } from './user.mapper.js';

export class DrizzleUserRepository implements UserRepository {
  constructor(private readonly db: Database) {}

  async findById(id: string): Promise<User | null> {
    const [row] = await this.db.select().from(users).where(eq(users.id, id)).limit(1);
    return row ? toDomainUser(row) : null;
  }

  async findByEmail(email: Email): Promise<User | null> {
    // La columna es citext: la comparación ya es insensible a mayúsculas.
    const [row] = await this.db.select().from(users).where(eq(users.email, email.value)).limit(1);
    return row ? toDomainUser(row) : null;
  }

  async save(user: User): Promise<boolean> {
    const { id, createdAt, ...changes } = toUserRow(user);
    try {
      await this.db
        .insert(users)
        .values({ id, createdAt, ...changes })
        .onConflictDoUpdate({ target: users.id, set: changes });
      return true;
    } catch (error) {
      if (isUniqueViolation(error, 'users_email_unique')) {
        return false;
      }
      throw error;
    }
  }
}
