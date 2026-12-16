import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import {
  ConflictError,
  NotFoundError,
  type ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { MAX_PASSKEYS_PER_USER, Passkey } from '../domain/passkey.js';
import { invalidPasskeyError } from './passkey-ceremony.js';
import { toPasskeySummary, type PasskeySummary } from './passkey-summary.js';
import type { AccountMailer } from './ports/account-mailer.js';
import type { PasskeyChallengeStore } from './ports/passkey-challenge-store.js';
import type { PasskeyRepository } from './ports/passkey-repository.js';
import type { UserRepository } from './ports/user-repository.js';
import type { WebAuthn } from './ports/web-authn.js';

/** Segundo paso: verifica la respuesta del autenticador, guarda la passkey y avisa. */
export class FinishPasskeyRegistration {
  constructor(
    private readonly users: UserRepository,
    private readonly passkeys: PasskeyRepository,
    private readonly webAuthn: WebAuthn,
    private readonly challenges: PasskeyChallengeStore,
    private readonly mailer: AccountMailer,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async execute(command: {
    userId: string;
    challengeId: string;
    name: string;
    credential: unknown;
  }): Promise<Result<PasskeySummary, ValidationError | ConflictError | NotFoundError>> {
    const pending = await this.challenges.take(command.challengeId);
    if (pending?.purpose !== 'registration' || pending.userId !== command.userId) {
      return err(invalidPasskeyError());
    }
    const user = await this.users.findById(command.userId);
    if (!user) {
      return err(new NotFoundError('user_not_found'));
    }
    const registered = await this.webAuthn.verifyRegistration(
      command.credential,
      pending.challenge,
    );
    if (!registered) {
      return err(invalidPasskeyError());
    }
    if ((await this.passkeys.listByUser(user.id)).length >= MAX_PASSKEYS_PER_USER) {
      return err(new ConflictError('passkey_limit_reached'));
    }
    const passkey = Passkey.register({
      id: this.ids.next(),
      userId: user.id,
      ...registered,
      name: command.name,
      createdAt: this.clock.now(),
    });
    if (!(await this.passkeys.save(passkey))) {
      return err(new ConflictError('passkey_already_registered'));
    }
    await this.mailer.sendPasskeyAdded({ email: user.email, locale: user.locale });
    return ok(toPasskeySummary(passkey));
  }
}
