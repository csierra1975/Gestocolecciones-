import { ForbiddenError, UnauthorizedError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { Email } from '../domain/email.js';
import type { SessionClient } from '../domain/refresh-session.js';
import type { PasswordHasher } from './ports/password-hasher.js';
import type { UserRepository } from './ports/user-repository.js';
import type { SessionIssuer, SessionTokens } from './session-issuer.js';

export interface LogInCommand {
  readonly email: string;
  readonly password: string;
  readonly client: SessionClient;
}

export type LogInError = UnauthorizedError | ForbiddenError;

const invalidCredentials = () => new UnauthorizedError('invalid_credentials');

/**
 * Inicio de sesión. Email inexistente, contraseña incorrecta o cuenta desactivada dan el
 * mismo error genérico; solo con la contraseña correcta se informa de que falta verificar
 * el email. Si el usuario no existe se verifica contra un hash señuelo para igualar tiempos.
 */
export class LogIn {
  private decoyHash: Promise<string> | undefined;

  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly sessions: SessionIssuer,
  ) {}

  async execute(command: LogInCommand): Promise<Result<SessionTokens, LogInError>> {
    const email = Email.create(command.email);
    const user = email.ok ? await this.users.findByEmail(email.value) : null;
    if (!user) {
      await this.hasher.verify(await this.decoy(), command.password);
      return err(invalidCredentials());
    }
    const matches = await this.hasher.verify(user.passwordHash, command.password);
    if (!matches || !user.isActive) {
      return err(invalidCredentials());
    }
    if (!user.isEmailVerified) {
      return err(new ForbiddenError('email_not_verified'));
    }
    return ok(await this.sessions.start(user, command.client));
  }

  private decoy(): Promise<string> {
    this.decoyHash ??= this.hasher.hash('decoy password that never matches');
    return this.decoyHash;
  }
}
