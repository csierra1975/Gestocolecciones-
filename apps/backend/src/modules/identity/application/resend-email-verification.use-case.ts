import type { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { ok, type Result } from '../../../shared-kernel/domain/result.js';
import { Email } from '../domain/email.js';
import type { EmailVerificationIssuer } from './email-verification-issuer.js';
import type { UserRepository } from './ports/user-repository.js';

export interface ResendEmailVerificationCommand {
  readonly email: string;
}

/**
 * Reenvía el enlace de verificación. Responde igual exista o no la cuenta, y solo envía
 * si existe, está activa y aún no está verificada.
 */
export class ResendEmailVerification {
  constructor(
    private readonly users: UserRepository,
    private readonly verification: EmailVerificationIssuer,
  ) {}

  async execute(command: ResendEmailVerificationCommand): Promise<Result<void, ValidationError>> {
    const email = Email.create(command.email);
    if (!email.ok) {
      return email;
    }
    const user = await this.users.findByEmail(email.value);
    if (user && user.isActive && !user.isEmailVerified) {
      await this.verification.issueFor(user);
    }
    return ok(undefined);
  }
}
