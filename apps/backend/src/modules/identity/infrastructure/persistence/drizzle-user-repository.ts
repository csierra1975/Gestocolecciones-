import { eq, inArray, sql } from 'drizzle-orm';
import type { PgUpdateSetSource } from 'drizzle-orm/pg-core';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import { isUniqueViolation } from '../../../../infrastructure/database/pg-errors.js';
import type { UserRepository } from '../../application/ports/user-repository.js';
import type { Email } from '../../domain/email.js';
import type { User, UserRole } from '../../domain/user.js';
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

  async listByRoles(roles: readonly UserRole[]): Promise<User[]> {
    const rows = await this.db
      .select()
      .from(users)
      .where(inArray(users.role, [...roles]))
      .orderBy(users.email);
    return rows.map(toDomainUser);
  }

  async save(user: User): Promise<boolean> {
    const row = toUserRow(user);
    const changes = user.pullChanges();
    // Solo se escribe lo que cambió: dos peticiones simultáneas sobre la misma cuenta (rol y
    // contraseña, por ejemplo) no se pisan con los valores viejos de la otra.
    const set: PgUpdateSetSource<typeof users> = {
      ...(changes.has('role') ? { role: row.role } : {}),
      ...(changes.has('password') ? { passwordHash: row.passwordHash } : {}),
      // La primera verificación manda, como en el dominio.
      ...(changes.has('emailVerified')
        ? { emailVerifiedAt: sql`coalesce(${users.emailVerifiedAt}, excluded.email_verified_at)` }
        : {}),
    };
    try {
      const insert = this.db.insert(users).values(row);
      await (Object.keys(set).length === 0
        ? insert.onConflictDoNothing({ target: users.id })
        : insert.onConflictDoUpdate({
            target: users.id,
            set: { ...set, updatedAt: sql`greatest(${users.updatedAt}, excluded.updated_at)` },
          }));
      return true;
    } catch (error) {
      if (isUniqueViolation(error, 'users_email_unique')) {
        return false;
      }
      throw error;
    }
  }
}
