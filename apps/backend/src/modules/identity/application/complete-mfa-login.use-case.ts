import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import {
  UnauthorizedError,
  type TooManyRequestsError,
  type ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { SessionClient } from '../domain/refresh-session.js';
import type { AccountTokenRepository } from './ports/account-token-repository.js';
import type { OpaqueTokenGenerator } from './ports/opaque-token-generator.js';
import type { UserRepository } from './ports/user-repository.js';
import type { SessionIssuer, SessionTokens } from './session-issuer.js';
import type { TwoFactorGuard } from './two-factor-guard.js';

export interface CompleteMfaLoginCommand {
  readonly mfaToken: string;
  readonly code: string;
  readonly client: SessionClient;
}

export type CompleteMfaLoginError = UnauthorizedError | ValidationError | TooManyRequestsError;

const expiredChallenge = () => new UnauthorizedError('mfa_challenge_expired');

/**
 * Segundo paso del login: el reto que emitió `LogIn` más un código TOTP o de recuperación.
 * Un código erróneo no gasta el reto (se puede reintentar mientras no caduque), pero cuenta
 * para el bloqueo progresivo propio del segundo factor, por cuenta y por IP.
 */
export class CompleteMfaLogin {
  constructor(
    private readonly tokens: AccountTokenRepository,
    private readonly users: UserRepository,
    private readonly generator: OpaqueTokenGenerator,
    private readonly twoFactor: TwoFactorGuard,
    private readonly sessions: SessionIssuer,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: CompleteMfaLoginCommand,
  ): Promise<Result<SessionTokens, CompleteMfaLoginError>> {
    const now = this.clock.now();
    const challenge = await this.tokens.findByHash(
      'mfa_challenge',
      this.generator.hash(command.mfaToken),
    );
    if (!challenge?.isUsable(now)) {
      return err(expiredChallenge());
    }
    const user = await this.users.findById(challenge.userId);
    if (!user?.isActive) {
      return err(expiredChallenge());
    }

    const checked = await this.twoFactor.check(user, command.code, command.client.ip);
    if (!checked.ok) {
      return checked;
    }

    if (!challenge.consume(now).ok) {
      return err(expiredChallenge());
    }
    await this.tokens.save(challenge);
    return ok(await this.sessions.start(user, command.client));
  }
}
