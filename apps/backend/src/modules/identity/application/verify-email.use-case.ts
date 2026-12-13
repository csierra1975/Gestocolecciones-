import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { invalidTokenError } from '../domain/account-token.js';
import type { AccountTokenRepository } from './ports/account-token-repository.js';
import type { OpaqueTokenGenerator } from './ports/opaque-token-generator.js';
import type { UserRepository } from './ports/user-repository.js';

export interface VerifyEmailCommand {
  readonly token: string;
}

/** Confirma el email con el token del enlace. Token desconocido, usado o caducado: `invalid_token`. */
export class VerifyEmail {
  constructor(
    private readonly tokens: AccountTokenRepository,
    private readonly users: UserRepository,
    private readonly generator: OpaqueTokenGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(command: VerifyEmailCommand): Promise<Result<void, ValidationError>> {
    const now = this.clock.now();
    const token = await this.tokens.findByHash(
      'email_verification',
      this.generator.hash(command.token),
    );
    if (!token) {
      return err(invalidTokenError());
    }
    const consumed = token.consume(now);
    if (!consumed.ok) {
      return consumed;
    }
    const user = await this.users.findById(token.userId);
    if (!user) {
      return err(invalidTokenError());
    }

    await this.tokens.save(token);
    user.verifyEmail(now);
    await this.users.save(user);
    return ok(undefined);
  }
}
