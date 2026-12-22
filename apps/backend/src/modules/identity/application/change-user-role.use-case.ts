import type { AdminAudit } from '../../../shared-kernel/application/ports/admin-audit.js';
import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import {
  ConflictError,
  NotFoundError,
  type ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { Email } from '../domain/email.js';
import type { UserRole } from '../domain/user.js';
import type { RefreshSessionRepository } from './ports/refresh-session-repository.js';
import type { UserRepository } from './ports/user-repository.js';

export interface ChangeUserRoleCommand {
  readonly email: string;
  readonly role: UserRole;
  /** Quién lo hace; `null` si es el comando del servidor. */
  readonly actorId: string | null;
}

export interface ChangeUserRoleResult {
  readonly previous: UserRole;
  readonly role: UserRole;
}

/**
 * Cambia el rol de una cuenta. Lo usan el comando del servidor (`user:role`, ADR 038) y
 * `GrantRole`, la vía web del súper administrador (ADR 090). Si el rol cambia, se revocan todas
 * sus sesiones: así nadie sigue renovando un token con el rol anterior (ADR 055).
 */
export class ChangeUserRole {
  constructor(
    private readonly users: UserRepository,
    private readonly sessions: RefreshSessionRepository,
    private readonly clock: Clock,
    private readonly audit: AdminAudit,
  ) {}

  async execute(
    command: ChangeUserRoleCommand,
  ): Promise<Result<ChangeUserRoleResult, ValidationError | NotFoundError | ConflictError>> {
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
      if (
        command.role === 'superadmin' &&
        (await this.users.listByRoles(['superadmin'])).length > 0
      ) {
        return err(new ConflictError('superadmin_already_exists'));
      }
      const now = this.clock.now();
      user.changeRole(command.role, now);
      await this.users.save(user);
      await this.sessions.revokeAllForUser(user.id, now, 'role_changed');
      await this.audit.record({
        actorId: command.actorId,
        action: 'role_changed',
        targetUserId: user.id,
        detail: `${previous} -> ${command.role}`,
      });
    }
    return ok({ previous, role: command.role });
  }
}
