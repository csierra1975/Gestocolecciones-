import {
  ConflictError,
  NotFoundError,
  type ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { MAX_PASSKEYS_PER_USER } from '../domain/passkey.js';
import { PASSKEY_CHALLENGE_TTL_MS, type PasskeyCeremonyStart } from './passkey-ceremony.js';
import type { OpaqueTokenGenerator } from './ports/opaque-token-generator.js';
import type { PasskeyChallengeStore } from './ports/passkey-challenge-store.js';
import type { PasskeyRepository } from './ports/passkey-repository.js';
import type { PasswordHasher } from './ports/password-hasher.js';
import type { UserRepository } from './ports/user-repository.js';
import type { WebAuthn } from './ports/web-authn.js';
import { invalidPasswordError } from './start-totp-enrollment.use-case.js';

/**
 * Primer paso para añadir una passkey: con la contraseña actual (una sesión robada no basta
 * para dejarse una puerta trasera) se generan las opciones de registro.
 */
export class StartPasskeyRegistration {
  constructor(
    private readonly users: UserRepository,
    private readonly hasher: PasswordHasher,
    private readonly passkeys: PasskeyRepository,
    private readonly webAuthn: WebAuthn,
    private readonly challenges: PasskeyChallengeStore,
    private readonly generator: OpaqueTokenGenerator,
  ) {}

  async execute(command: {
    userId: string;
    password: string;
  }): Promise<Result<PasskeyCeremonyStart, ValidationError | ConflictError | NotFoundError>> {
    const user = await this.users.findById(command.userId);
    if (!user) {
      return err(new NotFoundError('user_not_found'));
    }
    if (!(await this.hasher.verify(user.passwordHash, command.password))) {
      return err(invalidPasswordError());
    }
    const existing = await this.passkeys.listByUser(user.id);
    if (existing.length >= MAX_PASSKEYS_PER_USER) {
      return err(new ConflictError('passkey_limit_reached'));
    }
    const ceremony = await this.webAuthn.registrationOptions({
      userHandle: user.id,
      userName: user.email.value,
      exclude: existing.map((passkey) => {
        const { credentialId, transports } = passkey.toSnapshot();
        return { credentialId, transports };
      }),
    });
    const challengeId = this.generator.generate().token;
    await this.challenges.save(
      challengeId,
      { challenge: ceremony.challenge, userId: user.id, purpose: 'registration' },
      PASSKEY_CHALLENGE_TTL_MS,
    );
    return ok({ challengeId, options: ceremony.options });
  }
}
