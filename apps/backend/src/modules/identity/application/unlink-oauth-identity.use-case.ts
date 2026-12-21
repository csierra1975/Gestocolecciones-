import { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { isOAuthProviderName } from '../domain/oauth-identity.js';
import type { OAuthIdentityRepository } from './ports/oauth-identity-repository.js';

const notLinked = () => new NotFoundError('oauth_identity_not_found');

/**
 * Desvincula un proveedor de la cuenta. La cuenta sigue: se entra con la contraseña o con una
 * passkey (si se creó con el proveedor, la contraseña se pone con «He olvidado mi contraseña»).
 */
export class UnlinkOAuthIdentity {
  constructor(private readonly identities: OAuthIdentityRepository) {}

  async execute(command: {
    userId: string;
    provider: string;
  }): Promise<Result<void, NotFoundError>> {
    if (!isOAuthProviderName(command.provider)) {
      return err(notLinked());
    }
    return (await this.identities.remove(command.userId, command.provider))
      ? ok(undefined)
      : err(notLinked());
  }
}
