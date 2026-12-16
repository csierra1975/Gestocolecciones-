import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import { UnauthorizedError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { SessionClient } from '../domain/refresh-session.js';
import type { PasskeyChallengeStore } from './ports/passkey-challenge-store.js';
import type { PasskeyRepository } from './ports/passkey-repository.js';
import type { UserRepository } from './ports/user-repository.js';
import type { WebAuthn } from './ports/web-authn.js';
import type { SessionIssuer, SessionTokens } from './session-issuer.js';

const invalidPasskeyLogin = () => new UnauthorizedError('passkey_login_failed');

/**
 * Entra con una passkey. Exige verificación de usuario (huella, cara o PIN), así que ya
 * cuenta como dos factores y no pide TOTP. Todo fallo da el mismo error.
 */
export class FinishPasskeyLogin {
  constructor(
    private readonly users: UserRepository,
    private readonly passkeys: PasskeyRepository,
    private readonly webAuthn: WebAuthn,
    private readonly challenges: PasskeyChallengeStore,
    private readonly sessions: SessionIssuer,
    private readonly clock: Clock,
  ) {}

  async execute(command: {
    challengeId: string;
    credentialId: string;
    credential: unknown;
    client: SessionClient;
  }): Promise<Result<SessionTokens, UnauthorizedError>> {
    const pending = await this.challenges.take(command.challengeId);
    if (pending?.purpose !== 'authentication') {
      return err(invalidPasskeyLogin());
    }
    const passkey = await this.passkeys.findByCredentialId(command.credentialId);
    if (!passkey) {
      return err(invalidPasskeyLogin());
    }
    const user = await this.users.findById(passkey.userId);
    if (!user?.isActive || !user.isEmailVerified) {
      return err(invalidPasskeyLogin());
    }
    const { credentialId, publicKey, counter, transports } = passkey.toSnapshot();
    const assertion = await this.webAuthn.verifyAuthentication(
      command.credential,
      pending.challenge,
      { credentialId, publicKey, counter, transports },
    );
    if (!assertion) {
      return err(invalidPasskeyLogin());
    }
    passkey.recordUse(assertion.counter, assertion.backedUp, this.clock.now());
    await this.passkeys.save(passkey);
    return ok(await this.sessions.start(user, command.client));
  }
}
