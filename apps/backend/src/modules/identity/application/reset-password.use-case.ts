import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { invalidTokenError } from '../domain/account-token.js';
import type { NewPasswordValidator } from './new-password-validator.js';
import type { AccountMailer } from './ports/account-mailer.js';
import type { AccountTokenRepository } from './ports/account-token-repository.js';
import type { OpaqueTokenGenerator } from './ports/opaque-token-generator.js';
import type { PasswordHasher } from './ports/password-hasher.js';
import type { RefreshSessionRepository } from './ports/refresh-session-repository.js';
import type { UserRepository } from './ports/user-repository.js';

export interface ResetPasswordCommand {
  readonly token: string;
  readonly password: string;
}

/**
 * Fija una contraseña nueva con el token del email. La contraseña se valida antes de gastar
 * el token, para que un error de política no obligue a pedir otro enlace. Al cambiarla se
 * cierran todas las sesiones, se invalidan otros enlaces de reset y se avisa por email.
 * Abrir el enlace prueba que el email es suyo, así que también queda verificado.
 */
export class ResetPassword {
  constructor(
    private readonly tokens: AccountTokenRepository,
    private readonly users: UserRepository,
    private readonly sessions: RefreshSessionRepository,
    private readonly passwords: NewPasswordValidator,
    private readonly hasher: PasswordHasher,
    private readonly generator: OpaqueTokenGenerator,
    private readonly mailer: AccountMailer,
    private readonly clock: Clock,
  ) {}

  async execute(command: ResetPasswordCommand): Promise<Result<void, ValidationError>> {
    const now = this.clock.now();
    const token = await this.tokens.findByHash(
      'password_reset',
      this.generator.hash(command.token),
    );
    if (!token?.isUsable(now)) {
      return err(invalidTokenError());
    }
    const user = await this.users.findById(token.userId);
    if (!user?.isActive) {
      return err(invalidTokenError());
    }
    const password = await this.passwords.validate(command.password);
    if (!password.ok) {
      return password;
    }

    const consumed = token.consume(now);
    if (!consumed.ok) {
      return consumed;
    }
    await this.tokens.save(token);
    await this.tokens.invalidateAll(user.id, 'password_reset', now);

    user.changePassword(await this.hasher.hash(command.password), now);
    user.verifyEmail(now);
    await this.users.save(user);
    await this.sessions.revokeAllForUser(user.id, now, 'password_changed');
    await this.mailer.sendPasswordChanged({ email: user.email, locale: user.locale });
    return ok(undefined);
  }
}
