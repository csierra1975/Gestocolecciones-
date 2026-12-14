import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import type { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { ok, type Result } from '../../../shared-kernel/domain/result.js';
import { AccountToken } from '../domain/account-token.js';
import { Email } from '../domain/email.js';
import type { AccountMailer } from './ports/account-mailer.js';
import type { AccountTokenRepository } from './ports/account-token-repository.js';
import type { OpaqueTokenGenerator } from './ports/opaque-token-generator.js';
import type { UserRepository } from './ports/user-repository.js';

export interface RequestPasswordResetCommand {
  readonly email: string;
}

/**
 * «He olvidado mi contraseña». Responde igual exista o no la cuenta; si existe y está
 * activa, invalida los enlaces anteriores y envía uno nuevo de un solo uso (30 minutos).
 */
export class RequestPasswordReset {
  constructor(
    private readonly users: UserRepository,
    private readonly tokens: AccountTokenRepository,
    private readonly generator: OpaqueTokenGenerator,
    private readonly mailer: AccountMailer,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(command: RequestPasswordResetCommand): Promise<Result<void, ValidationError>> {
    const email = Email.create(command.email);
    if (!email.ok) {
      return email;
    }
    const user = await this.users.findByEmail(email.value);
    if (!user?.isActive) {
      return ok(undefined);
    }
    const now = this.clock.now();
    await this.tokens.invalidateAll(user.id, 'password_reset', now);
    const { token, hash } = this.generator.generate();
    await this.tokens.save(
      AccountToken.issue({
        id: this.ids.next(),
        userId: user.id,
        purpose: 'password_reset',
        tokenHash: hash,
        now,
      }),
    );
    await this.mailer.sendPasswordReset({ email: user.email, locale: user.locale }, token);
    return ok(undefined);
  }
}
