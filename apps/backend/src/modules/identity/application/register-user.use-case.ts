import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import type { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import { ok, type Result } from '../../../shared-kernel/domain/result.js';
import { Email } from '../domain/email.js';
import { User, type Locale } from '../domain/user.js';
import type { EmailVerificationIssuer } from './email-verification-issuer.js';
import type { NewPasswordValidator } from './new-password-validator.js';
import type { AccountMailer } from './ports/account-mailer.js';
import type { PasswordHasher } from './ports/password-hasher.js';
import type { UserRepository } from './ports/user-repository.js';

export interface RegisterUserCommand {
  readonly email: string;
  readonly password: string;
  readonly locale: Locale;
}

/**
 * Alta de cuenta con verificación obligatoria. No revela si el email ya existe: en ese
 * caso responde igual y avisa al titular por email. El hash se calcula siempre, antes de
 * buscar, para que el tiempo de respuesta tampoco lo delate.
 */
export class RegisterUser {
  constructor(
    private readonly users: UserRepository,
    private readonly passwords: NewPasswordValidator,
    private readonly hasher: PasswordHasher,
    private readonly verification: EmailVerificationIssuer,
    private readonly mailer: AccountMailer,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(command: RegisterUserCommand): Promise<Result<void, ValidationError>> {
    const email = Email.create(command.email);
    if (!email.ok) {
      return email;
    }
    const password = await this.passwords.validate(command.password);
    if (!password.ok) {
      return password;
    }
    const passwordHash = await this.hasher.hash(command.password);

    const existing = await this.users.findByEmail(email.value);
    if (existing) {
      await this.mailer.sendAlreadyRegistered({ email: existing.email, locale: existing.locale });
      return ok(undefined);
    }

    const user = User.register({
      id: this.ids.next(),
      email: email.value,
      passwordHash,
      locale: command.locale,
      now: this.clock.now(),
    });
    if (!(await this.users.save(user))) {
      // Carrera con otro registro del mismo email: se trata igual que si ya existiera.
      await this.mailer.sendAlreadyRegistered({ email: user.email, locale: user.locale });
      return ok(undefined);
    }
    await this.verification.issueFor(user);
    return ok(undefined);
  }
}
