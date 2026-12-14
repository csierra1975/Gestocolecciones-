import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { OpaqueTokenGenerator } from './ports/opaque-token-generator.js';
import type { RefreshSessionRepository } from './ports/refresh-session-repository.js';

export interface LogOutCommand {
  readonly refreshToken: string | undefined;
}

/** Cierra la sesión actual: revoca la familia del refresh token. Es idempotente. */
export class LogOut {
  constructor(
    private readonly sessions: RefreshSessionRepository,
    private readonly generator: OpaqueTokenGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(command: LogOutCommand): Promise<void> {
    if (!command.refreshToken) {
      return;
    }
    const session = await this.sessions.findByHash(this.generator.hash(command.refreshToken));
    if (session) {
      await this.sessions.revokeFamily(session.familyId, this.clock.now(), 'logout');
    }
  }
}
