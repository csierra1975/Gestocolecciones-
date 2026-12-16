import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import { AccountToken } from '../domain/account-token.js';
import type { User } from '../domain/user.js';
import type { AccountTokenRepository } from './ports/account-token-repository.js';
import type { OpaqueTokenGenerator } from './ports/opaque-token-generator.js';
import type { TotpFactorRepository } from './ports/totp-factor-repository.js';

/** Lo que recibe el cliente cuando la contraseña es correcta pero falta el segundo factor. */
export interface MfaChallenge {
  /** En claro solo aquí: el cliente lo devuelve junto al código en el segundo paso. */
  readonly mfaToken: string;
  readonly expiresAt: Date;
}

/**
 * Decide si el login necesita segundo factor y, si es así, emite el reto: un token de un
 * solo uso y vida corta que demuestra que la contraseña ya se comprobó.
 */
export class MfaChallengeIssuer {
  constructor(
    private readonly factors: TotpFactorRepository,
    private readonly tokens: AccountTokenRepository,
    private readonly generator: OpaqueTokenGenerator,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
  ) {}

  async issueIfRequired(user: User): Promise<MfaChallenge | null> {
    const factor = await this.factors.findByUser(user.id);
    if (!factor?.isConfirmed) {
      return null;
    }
    const now = this.clock.now();
    await this.tokens.invalidateAll(user.id, 'mfa_challenge', now);
    const { token, hash } = this.generator.generate();
    const challenge = AccountToken.issue({
      id: this.ids.next(),
      userId: user.id,
      purpose: 'mfa_challenge',
      tokenHash: hash,
      now,
    });
    await this.tokens.save(challenge);
    return { mfaToken: token, expiresAt: challenge.expiresAt };
  }
}
