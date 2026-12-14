import { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { UserRepository } from './ports/user-repository.js';
import { toSessionUser, type SessionUser } from './session-issuer.js';

/** Datos de la cuenta autenticada (GET /me). */
export class GetCurrentUser {
  constructor(private readonly users: UserRepository) {}

  async execute(query: { userId: string }): Promise<Result<SessionUser, NotFoundError>> {
    const user = await this.users.findById(query.userId);
    return user ? ok(toSessionUser(user)) : err(new NotFoundError('user_not_found'));
  }
}
