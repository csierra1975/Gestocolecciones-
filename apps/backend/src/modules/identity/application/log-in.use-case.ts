import {
  ForbiddenError,
  TooManyRequestsError,
  UnauthorizedError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { Email } from '../domain/email.js';
import type { SessionClient } from '../domain/refresh-session.js';
import type { LoginThrottle } from './login-throttle.js';
import type { MfaChallenge, MfaChallengeIssuer } from './mfa-challenge-issuer.js';
import type { PasswordHasher } from './ports/password-hasher.js';
import type { UserRepository } from './ports/user-repository.js';
import type { SessionIssuer, SessionTokens } from './session-issuer.js';

export interface LogInCommand {
  readonly email: string;
  readonly password: string;
  readonly client: SessionClient;
}

export type LogInError = UnauthorizedError | ForbiddenError | TooManyRequestsError;

/** O la sesión, o el reto del segundo factor si la cuenta lo tiene activado. */
export type LogInOutcome =
  | { readonly kind: 'session'; readonly tokens: SessionTokens }
  | { readonly kind: 'mfa_required'; readonly challenge: MfaChallenge };

const invalidCredentials = () => new UnauthorizedError('invalid_credentials');

/**
 * Inicio de sesión. Email inexistente, contraseña incorrecta o cuenta desactivada dan el
 * mismo error genérico; solo con la contraseña correcta se informa de que falta verificar
 * el email. Si el usuario no existe se verifica contra un hash señuelo para igualar tiempos.
 * Los fallos alimentan el bloqueo progresivo por cuenta y por IP; mientras dure, ni se
 * comprueba la contraseña. Con la verificación en dos pasos activa no hay sesión todavía:
 * se devuelve un reto que se completa con `CompleteMfaLogin`.
 */
export class LogIn {
  private decoyHash: Promise<string> | undefined;

  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly sessions: SessionIssuer,
    private readonly throttle: LoginThrottle,
    private readonly mfa: MfaChallengeIssuer,
  ) {}

  async execute(command: LogInCommand): Promise<Result<LogInOutcome, LogInError>> {
    const attempt = { email: command.email, ip: command.client.ip };
    const waitMs = await this.throttle.retryAfterMs(attempt);
    if (waitMs > 0) {
      return err(new TooManyRequestsError(Math.ceil(waitMs / 1000), 'login_locked'));
    }

    const email = Email.create(command.email);
    const user = email.ok ? await this.users.findByEmail(email.value) : null;
    if (!user) {
      await this.hasher.verify(await this.decoy(), command.password);
      await this.throttle.recordFailure(attempt);
      return err(invalidCredentials());
    }
    const matches = await this.hasher.verify(user.passwordHash, command.password);
    if (!matches || !user.isActive) {
      await this.throttle.recordFailure(attempt);
      return err(invalidCredentials());
    }
    await this.throttle.recordSuccess(attempt);
    if (!user.isEmailVerified) {
      return err(new ForbiddenError('email_not_verified'));
    }
    const challenge = await this.mfa.issueIfRequired(user);
    if (challenge) {
      return ok({ kind: 'mfa_required', challenge });
    }
    return ok({ kind: 'session', tokens: await this.sessions.start(user, command.client) });
  }

  private decoy(): Promise<string> {
    this.decoyHash ??= this.hasher.hash('decoy password that never matches');
    return this.decoyHash;
  }
}
