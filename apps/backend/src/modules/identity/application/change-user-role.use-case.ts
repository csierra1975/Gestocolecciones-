import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import { NotFoundError, type ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { Email } from '../domain/email.js';
import type { UserRole } from '../domain/user.js';
import type { RefreshSessionRepository } from './ports/refresh-session-repository.js';
import type { UserRepository } from './ports/user-repository.js';

export interface ChangeUserRoleCommand {
  readonly email: string;
  readonly role: UserRole;
}

export interface ChangeUserRoleResult {
  readonly previous: UserRole;
  readonly role: UserRole;
}

/**
 * Cambia el rol de una cuenta. No tiene endpoint público: lo usa el comando de administración
 * (`user:role`), que solo se ejecuta con acceso al servidor (ADR 038). Si el rol cambia, se
 * revocan todas sus sesiones: así nadie sigue renovando un token con el rol anterior (ADR 055).
 */
export class ChangeUserRole {
  constructor(
    private readonly users: UserRepository,
    private readonly sessions: RefreshSessionRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: ChangeUserRoleCommand,
  ): Promise<Result<ChangeUserRoleResult, ValidationError | NotFoundError>> {
    const email = Email.create(command.email);
    if (!email.ok) {
      return email;
    }
    const user = await this.users.findByEmail(email.value);
    if (!user) {
      return err(new NotFoundError('user_not_found'));
    }
    const previous = user.role;
    if (previous !== command.role) {
      const now = this.clock.now();
      user.changeRole(command.role, now);
      await this.users.save(user);
      await this.sessions.revokeAllForUser(user.id, now, 'role_changed');
    }
    return ok({ previous, role: command.role });
  }
}
