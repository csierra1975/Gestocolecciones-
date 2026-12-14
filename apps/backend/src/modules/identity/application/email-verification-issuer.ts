import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import { AccountToken } from '../domain/account-token.js';
import type { User } from '../domain/user.js';
import type { AccountMailer } from './ports/account-mailer.js';
import type { AccountTokenRepository } from './ports/account-token-repository.js';
import type { OpaqueTokenGenerator } from './ports/opaque-token-generator.js';

/**
 * Emite un token de verificación nuevo (invalidando los anteriores, así solo vale el
 * último enlace enviado) y lo envía por email. Lo comparten el registro y el reenvío.
 */
export class EmailVerificationIssuer {
  constructor(
    private readonly tokens: AccountTokenRepository,
    private readonly generator: OpaqueTokenGenerator,
    private readonly mailer: AccountMailer,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async issueFor(user: User): Promise<void> {
    const now = this.clock.now();
    await this.tokens.invalidateAll(user.id, 'email_verification', now);
    const { token, hash } = this.generator.generate();
    await this.tokens.save(
      AccountToken.issue({
        id: this.ids.next(),
        userId: user.id,
        purpose: 'email_verification',
        tokenHash: hash,
        now,
      }),
    );
    await this.mailer.sendEmailVerification({ email: user.email, locale: user.locale }, token);
  }
}
