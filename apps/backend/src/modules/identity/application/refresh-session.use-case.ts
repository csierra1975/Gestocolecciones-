import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import { UnauthorizedError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { SessionClient } from '../domain/refresh-session.js';
import type { OpaqueTokenGenerator } from './ports/opaque-token-generator.js';
import type { RefreshSessionRepository } from './ports/refresh-session-repository.js';
import type { UserRepository } from './ports/user-repository.js';
import type { SessionIssuer, SessionTokens } from './session-issuer.js';

export interface RefreshSessionCommand {
  readonly refreshToken: string;
  readonly client: SessionClient;
}

const invalidRefresh = () => new UnauthorizedError('invalid_refresh_token');

/**
 * Renueva la sesión rotando el refresh token. Si llega un token ya rotado, alguien lo ha
 * reutilizado (robo probable): se revoca toda la familia y ambos tendrán que volver a entrar.
 */
export class RefreshUserSession {
  constructor(
    private readonly sessions: RefreshSessionRepository,
    private readonly users: UserRepository,
    private readonly generator: OpaqueTokenGenerator,
    private readonly issuer: SessionIssuer,
    private readonly clock: Clock,
  ) {}

  async execute(command: RefreshSessionCommand): Promise<Result<SessionTokens, UnauthorizedError>> {
    const now = this.clock.now();
    const session = await this.sessions.findByHash(this.generator.hash(command.refreshToken));
    if (!session) {
      return err(invalidRefresh());
    }
    if (session.wasRotated) {
      await this.sessions.revokeFamily(session.familyId, now, 'reuse_detected');
      return err(invalidRefresh());
    }
    if (!session.isActive(now)) {
      return err(invalidRefresh());
    }
    const user = await this.users.findById(session.userId);
    if (!user?.isActive) {
      await this.sessions.revokeFamily(session.familyId, now, 'account_unavailable');
      return err(invalidRefresh());
    }
    const tokens = await this.issuer.rotate(user, session, command.client);
    if (!tokens) {
      // Otra renovación con el mismo token ganó la carrera: es una reutilización.
      await this.sessions.revokeFamily(session.familyId, now, 'reuse_detected');
      return err(invalidRefresh());
    }
    return ok(tokens);
  }
}
