import {
  ConflictError,
  NotFoundError,
  ValidationError,
  type TooManyRequestsError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { MAX_PASSKEYS_PER_USER } from '../domain/passkey.js';
import { PASSKEY_CHALLENGE_TTL_MS, type PasskeyCeremonyStart } from './passkey-ceremony.js';
import type { OpaqueTokenGenerator } from './ports/opaque-token-generator.js';
import type { PasskeyChallengeStore } from './ports/passkey-challenge-store.js';
import type { PasskeyRepository } from './ports/passkey-repository.js';
import type { UserRepository } from './ports/user-repository.js';
import type { WebAuthn } from './ports/web-authn.js';
import type { PasswordConfirmation } from './password-confirmation.js';
import type { TotpFactorRepository } from './ports/totp-factor-repository.js';
import type { TwoFactorGuard } from './two-factor-guard.js';

/** Con la verificación en dos pasos activa hace falta además un código. */
export const twoFactorCodeRequiredError = (): ValidationError =>
  new ValidationError([{ path: 'code', code: 'required' }], 'two_factor_code_required');

/**
 * Primer paso para añadir una passkey: con la contraseña actual y, si la cuenta tiene la
 * verificación en dos pasos, también un código (una passkey entra sin segundo factor, así que
 * una sesión robada más una contraseña filtrada no deben bastar para dejarse una puerta
 * trasera) se generan las opciones de registro.
 */
export class StartPasskeyRegistration {
  constructor(
    private readonly users: UserRepository,
    private readonly password: PasswordConfirmation,
    private readonly factors: TotpFactorRepository,
    private readonly twoFactor: TwoFactorGuard,
    private readonly passkeys: PasskeyRepository,
    private readonly webAuthn: WebAuthn,
    private readonly challenges: PasskeyChallengeStore,
    private readonly generator: OpaqueTokenGenerator,
  ) {}

  async execute(command: {
    userId: string;
    password: string;
    code?: string | undefined;
    ip: string | null;
  }): Promise<
    Result<
      PasskeyCeremonyStart,
      ValidationError | ConflictError | NotFoundError | TooManyRequestsError
    >
  > {
    const user = await this.users.findById(command.userId);
    if (!user) {
      return err(new NotFoundError('user_not_found'));
    }
    const confirmed = await this.password.confirm(user, command.password, command.ip);
    if (!confirmed.ok) {
      return confirmed;
    }
    if ((await this.factors.findByUser(user.id))?.isConfirmed) {
      if (!command.code) {
        return err(twoFactorCodeRequiredError());
      }
      const checked = await this.twoFactor.check(user, command.code, command.ip);
      if (!checked.ok) {
        return checked;
      }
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
