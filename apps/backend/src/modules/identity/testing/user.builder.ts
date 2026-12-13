import { Email } from '../domain/email.js';
import {
  User,
  type Locale,
  type UserProps,
  type UserRole,
  type UserStatus,
} from '../domain/user.js';

const DEFAULT_NOW = new Date('2026-01-01T00:00:00.000Z');

/** Builder de usuarios para tests: `aUser().withEmail('a@b.com').verified().build()`. */
export class UserBuilder {
  private props: UserProps = {
    id: '00000000-0000-7000-8000-000000000001',
    email: email('ada@example.com'),
    passwordHash: 'hashed:correct horse battery',
    role: 'user',
    status: 'active',
    emailVerifiedAt: null,
    locale: 'es',
    createdAt: DEFAULT_NOW,
    updatedAt: DEFAULT_NOW,
  };

  withId(id: string): this {
    this.props = { ...this.props, id };
    return this;
  }

  withEmail(value: string): this {
    this.props = { ...this.props, email: email(value) };
    return this;
  }

  withPasswordHash(passwordHash: string): this {
    this.props = { ...this.props, passwordHash };
    return this;
  }

  withRole(role: UserRole): this {
    this.props = { ...this.props, role };
    return this;
  }

  withStatus(status: UserStatus): this {
    this.props = { ...this.props, status };
    return this;
  }

  withLocale(locale: Locale): this {
    this.props = { ...this.props, locale };
    return this;
  }

  verified(at: Date = DEFAULT_NOW): this {
    this.props = { ...this.props, emailVerifiedAt: at };
    return this;
  }

  build(): User {
    return User.restore(this.props);
  }
}

export const aUser = (): UserBuilder => new UserBuilder();

function email(value: string): Email {
  const result = Email.create(value);
  if (!result.ok) {
    throw new Error(`email de test no válido: ${value}`);
  }
  return result.value;
}
