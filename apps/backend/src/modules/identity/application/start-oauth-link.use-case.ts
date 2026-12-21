import { ConflictError, type NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, type Result } from '../../../shared-kernel/domain/result.js';
import { isOAuthProviderName } from '../domain/oauth-identity.js';
import {
  oauthProviderNotFound,
  type OAuthFlowStart,
  type OAuthFlowStarter,
} from './oauth-flow-starter.js';
import type { OAuthIdentityRepository } from './ports/oauth-identity-repository.js';
import type { UserRepository } from './ports/user-repository.js';

export const oauthAlreadyLinked = () => new ConflictError('oauth_already_linked');

/** Vincular un proveedor a la cuenta con sesión: la ida al proveedor. */
export class StartOAuthLink {
  constructor(
    private readonly users: UserRepository,
    private readonly identities: OAuthIdentityRepository,
    private readonly starter: OAuthFlowStarter,
  ) {}

  async execute(command: {
    userId: string;
    provider: string;
  }): Promise<Result<OAuthFlowStart, NotFoundError | ConflictError>> {
    const user = await this.users.findById(command.userId);
    if (!user || !isOAuthProviderName(command.provider)) {
      return err(oauthProviderNotFound());
    }
    const linked = await this.identities.listByUser(user.id);
    if (linked.some((identity) => identity.provider === command.provider)) {
      return err(oauthAlreadyLinked());
    }
    return this.starter.start({ provider: command.provider, userId: user.id, locale: user.locale });
  }
}
