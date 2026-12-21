import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import { UnauthorizedError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { SessionClient } from '../domain/refresh-session.js';
import type { LogInOutcome } from './log-in.use-case.js';
import type { MfaChallengeIssuer } from './mfa-challenge-issuer.js';
import type { AccountTokenRepository } from './ports/account-token-repository.js';
import type { OpaqueTokenGenerator } from './ports/opaque-token-generator.js';
import type { UserRepository } from './ports/user-repository.js';
import type { SessionIssuer } from './session-issuer.js';

const invalidTicket = () => new UnauthorizedError('oauth_ticket_invalid');

/**
 * Canjea el ticket de la vuelta del proveedor por la sesión. El proveedor cuenta como un
 * factor: con la verificación en dos pasos activa, devuelve el reto igual que el login.
 */
export class CompleteOAuthLogin {
  constructor(
    private readonly tokens: AccountTokenRepository,
    private readonly users: UserRepository,
    private readonly generator: OpaqueTokenGenerator,
    private readonly mfa: MfaChallengeIssuer,
    private readonly sessions: SessionIssuer,
    private readonly clock: Clock,
  ) {}

  async execute(command: {
    ticket: string;
    client: SessionClient;
  }): Promise<Result<LogInOutcome, UnauthorizedError>> {
    const now = this.clock.now();
    const ticket = await this.tokens.findByHash('oauth_login', this.generator.hash(command.ticket));
    if (!ticket?.isUsable(now) || !(await this.tokens.consume(ticket.id, now))) {
      return err(invalidTicket());
    }
    const user = await this.users.findById(ticket.userId);
    if (!user?.isActive) {
      return err(invalidTicket());
    }
    const challenge = await this.mfa.issueIfRequired(user);
    if (challenge) {
      return ok({ kind: 'mfa_required', challenge });
    }
    return ok({ kind: 'session', tokens: await this.sessions.start(user, command.client) });
  }
}
