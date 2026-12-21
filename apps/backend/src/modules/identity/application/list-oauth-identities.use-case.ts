import type { OAuthProviderName } from '../domain/oauth-identity.js';
import type { OAuthIdentityRepository } from './ports/oauth-identity-repository.js';

export interface OAuthIdentitySummary {
  readonly provider: OAuthProviderName;
  readonly email: string | null;
  readonly linkedAt: Date;
}

/** Proveedores vinculados a la cuenta. */
export class ListOAuthIdentities {
  constructor(private readonly identities: OAuthIdentityRepository) {}

  async execute(command: { userId: string }): Promise<OAuthIdentitySummary[]> {
    const linked = await this.identities.listByUser(command.userId);
    return linked.map((identity) => ({
      provider: identity.provider,
      email: identity.email,
      linkedAt: identity.createdAt,
    }));
  }
}
