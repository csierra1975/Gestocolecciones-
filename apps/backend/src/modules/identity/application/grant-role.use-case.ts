import {
  ConflictError,
  NotFoundError,
  type TooManyRequestsError,
  type ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { Email } from '../domain/email.js';
import type { DelegableRole } from '../domain/user.js';
import type { ChangeUserRole } from './change-user-role.use-case.js';
import type { TotpFactorRepository } from './ports/totp-factor-repository.js';
import type { UserRepository } from './ports/user-repository.js';
import type { TwoFactorGuard } from './two-factor-guard.js';

export interface GrantRoleCommand {
  readonly actorId: string;
  readonly email: string;
  readonly role: DelegableRole;
  /** Código TOTP o de recuperación de quien concede: con solo la sesión no basta. */
  readonly code: string;
  readonly ip: string | null;
}

export interface GrantedRole {
  readonly email: string;
  readonly role: DelegableRole;
}

export type GrantRoleError = ValidationError | ConflictError | NotFoundError | TooManyRequestsError;

/**
 * Da o quita un rol desde la web (ADR 090). La ruta exige súper administrador y aquí se pide
 * además su segundo factor. Solo a cuentas activas y con el email confirmado, y nunca toca la
 * cuenta del súper administrador.
 */
export class GrantRole {
  constructor(
    private readonly users: UserRepository,
    private readonly factors: TotpFactorRepository,
    private readonly twoFactor: TwoFactorGuard,
    private readonly changeRole: ChangeUserRole,
  ) {}

  async execute(command: GrantRoleCommand): Promise<Result<GrantedRole, GrantRoleError>> {
    const actor = await this.users.findById(command.actorId);
    if (!actor) {
      return err(new NotFoundError('user_not_found'));
    }
    if (!(await this.factors.findByUser(actor.id))?.isConfirmed) {
      return err(new ConflictError('totp_not_enabled'));
    }
    const checked = await this.twoFactor.check(actor, command.code, command.ip);
    if (!checked.ok) {
      return checked;
    }
    const email = Email.create(command.email);
    if (!email.ok) {
      return email;
    }
    const target = await this.users.findByEmail(email.value);
    if (!target) {
      return err(new NotFoundError('user_not_found'));
    }
    if (target.role === 'superadmin') {
      return err(new ConflictError('superadmin_protected'));
    }
    if (command.role !== 'user' && !(target.isActive && target.isEmailVerified)) {
      return err(new ConflictError('account_not_eligible'));
    }
    const changed = await this.changeRole.execute({
      email: target.email.value,
      role: command.role,
      actorId: actor.id,
    });
    return changed.ok ? ok({ email: target.email.value, role: command.role }) : changed;
  }
}
