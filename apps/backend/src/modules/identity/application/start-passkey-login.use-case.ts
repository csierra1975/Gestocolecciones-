import { PASSKEY_CHALLENGE_TTL_MS, type PasskeyCeremonyStart } from './passkey-ceremony.js';
import type { OpaqueTokenGenerator } from './ports/opaque-token-generator.js';
import type { PasskeyChallengeStore } from './ports/passkey-challenge-store.js';
import type { WebAuthn } from './ports/web-authn.js';

/**
 * Opciones para entrar con passkey sin escribir el email: el navegador ofrece las passkeys
 * que tenga para este sitio (credenciales «descubribles»).
 */
export class StartPasskeyLogin {
  constructor(
    private readonly webAuthn: WebAuthn,
    private readonly challenges: PasskeyChallengeStore,
    private readonly generator: OpaqueTokenGenerator,
  ) {}

  async execute(): Promise<PasskeyCeremonyStart> {
    const ceremony = await this.webAuthn.authenticationOptions();
    const challengeId = this.generator.generate().token;
    await this.challenges.save(
      challengeId,
      { challenge: ceremony.challenge, userId: null, purpose: 'authentication' },
      PASSKEY_CHALLENGE_TTL_MS,
    );
    return { challengeId, options: ceremony.options };
  }
}
