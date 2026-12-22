import type { Email } from './email.js';

export const USER_ROLES = ['user', 'moderator', 'admin', 'superadmin'] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** Roles que el súper administrador puede dar desde la web. `superadmin` solo con el comando. */
export const DELEGABLE_ROLES = ['user', 'moderator', 'admin'] as const;
export type DelegableRole = (typeof DELEGABLE_ROLES)[number];

/** El súper administrador puede todo lo que pide cualquier rol (ADR 090). */
export function roleSatisfies(role: UserRole, required: readonly string[]): boolean {
  return role === 'superadmin' || required.includes(role);
}

export const USER_STATUSES = ['active', 'disabled'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const LOCALES = ['es', 'en'] as const;
export type Locale = (typeof LOCALES)[number];
export const DEFAULT_LOCALE: Locale = 'es';

export interface UserProps {
  readonly id: string;
  readonly email: Email;
  readonly passwordHash: string;
  readonly role: UserRole;
  readonly status: UserStatus;
  readonly emailVerifiedAt: Date | null;
  readonly locale: Locale;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

/** Qué cambió desde que se cargó la cuenta: persistencia escribe solo eso (ver `pullChanges`). */
export type UserChange = 'role' | 'password' | 'emailVerified';

export interface RegisterUserProps {
  readonly id: string;
  readonly email: Email;
  readonly passwordHash: string;
  readonly locale: Locale;
  readonly now: Date;
}

/**
 * Cuenta de usuario (agregado del módulo identity). Solo guarda el hash de la contraseña,
 * nunca la contraseña. Toda cuenta nace con rol `user` y el email sin verificar.
 */
export class User {
  private readonly changes = new Set<UserChange>();

  private constructor(private props: UserProps) {}

  static register({ id, email, passwordHash, locale, now }: RegisterUserProps): User {
    return new User({
      id,
      email,
      passwordHash,
      role: 'user',
      status: 'active',
      emailVerifiedAt: null,
      locale,
      createdAt: now,
      updatedAt: now,
    });
  }

  /** Reconstruye un usuario desde persistencia, sin aplicar reglas de alta. */
  static restore(props: UserProps): User {
    return new User({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get email(): Email {
    return this.props.email;
  }

  get passwordHash(): string {
    return this.props.passwordHash;
  }

  get role(): UserRole {
    return this.props.role;
  }

  get status(): UserStatus {
    return this.props.status;
  }

  get emailVerifiedAt(): Date | null {
    return this.props.emailVerifiedAt;
  }

  get locale(): Locale {
    return this.props.locale;
  }

  get createdAt(): Date {
    return this.props.createdAt;
  }

  get updatedAt(): Date {
    return this.props.updatedAt;
  }

  get isEmailVerified(): boolean {
    return this.props.emailVerifiedAt !== null;
  }

  get isActive(): boolean {
    return this.props.status === 'active';
  }

  hasRole(role: UserRole): boolean {
    return this.props.role === role;
  }

  /** Cambia el rol. Es idempotente: si ya lo tiene, no cambia nada ni la fecha. */
  changeRole(role: UserRole, now: Date): void {
    if (this.props.role === role) {
      return;
    }
    this.props = { ...this.props, role, updatedAt: now };
    this.changes.add('role');
  }

  /** Marca el email como verificado. Es idempotente: conserva la primera fecha. */
  verifyEmail(now: Date): void {
    if (this.props.emailVerifiedAt !== null) {
      return;
    }
    this.props = { ...this.props, emailVerifiedAt: now, updatedAt: now };
    this.changes.add('emailVerified');
  }

  changePassword(passwordHash: string, now: Date): void {
    this.props = { ...this.props, passwordHash, updatedAt: now };
    this.changes.add('password');
  }

  /**
   * Cambios hechos desde que se cargó (o desde la última llamada); se vacían al leerlos. Así
   * guardar una cuenta no pisa lo que otra petición cambió a la vez en otros datos (p. ej. un
   * cambio de rol mientras se restablece la contraseña).
   */
  pullChanges(): ReadonlySet<UserChange> {
    const pulled = new Set(this.changes);
    this.changes.clear();
    return pulled;
  }

  /** Copia de las propiedades para los mappers de persistencia. */
  toSnapshot(): UserProps {
    return { ...this.props };
  }
}
