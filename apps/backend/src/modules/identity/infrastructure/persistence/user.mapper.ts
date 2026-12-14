import { Email } from '../../domain/email.js';
import { LOCALES, USER_ROLES, USER_STATUSES, User, type Locale } from '../../domain/user.js';
import type { UserRow } from './identity.schema.js';

/** Traduce entre la fila de `users` y el agregado. Falla alto si la fila es incoherente. */
export function toDomainUser(row: UserRow): User {
  const email = Email.create(row.email);
  if (!email.ok) {
    throw new Error(`users.email no válido en la fila ${row.id}`);
  }
  return User.restore({
    id: row.id,
    email: email.value,
    passwordHash: row.passwordHash,
    role: oneOf(USER_ROLES, row.role, 'role'),
    status: oneOf(USER_STATUSES, row.status, 'status'),
    emailVerifiedAt: row.emailVerifiedAt,
    locale: oneOf(LOCALES, row.locale, 'locale') satisfies Locale,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  });
}

export function toUserRow(user: User): UserRow {
  const snapshot = user.toSnapshot();
  return {
    id: snapshot.id,
    email: snapshot.email.value,
    passwordHash: snapshot.passwordHash,
    role: snapshot.role,
    status: snapshot.status,
    emailVerifiedAt: snapshot.emailVerifiedAt,
    locale: snapshot.locale,
    createdAt: snapshot.createdAt,
    updatedAt: snapshot.updatedAt,
  };
}

function oneOf<T extends string>(allowed: readonly T[], value: string, column: string): T {
  if (!(allowed as readonly string[]).includes(value)) {
    throw new Error(`users.${column} con valor inesperado`);
  }
  return value as T;
}
