import {
  ConflictError,
  type NotFoundError,
  type TooManyRequestsError,
  type ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, type Result } from '../../../shared-kernel/domain/result.js';
import { isOAuthProviderName } from '../domain/oauth-identity.js';
import {
  oauthProviderNotFound,
  type OAuthFlowStart,
  type OAuthFlowStarter,
} from './oauth-flow-starter.js';
import type { PasswordConfirmation } from './password-confirmation.js';
import type { TotpFactorRepository } from './ports/totp-factor-repository.js';
import { twoFactorCodeRequiredError } from './start-passkey-registration.use-case.js';
import type { TwoFactorGuard } from './two-factor-guard.js';
import type { OAuthIdentityRepository } from './ports/oauth-identity-repository.js';
import type { UserRepository } from './ports/user-repository.js';

export const oauthAlreadyLinked = () => new ConflictError('oauth_already_linked');

/**
 * Vincular un proveedor a la cuenta con sesión: la ida al proveedor. El proveedor permite
 * entrar sin contraseña, así que (como al añadir una passkey) pide la contraseña actual y, con
 * la verificación en dos pasos, un código: una sesión robada no puede dejarse una puerta trasera.
 */
export class StartOAuthLink {
  constructor(
    private readonly users: UserRepository,
    private readonly password: PasswordConfirmation,
    private readonly factors: TotpFactorRepository,
    private readonly twoFactor: TwoFactorGuard,
    private readonly identities: OAuthIdentityRepository,
    private readonly starter: OAuthFlowStarter,
  ) {}

  async execute(command: {
    userId: string;
    provider: string;
    password: string;
    code?: string | undefined;
    ip: string | null;
  }): Promise<
    Result<OAuthFlowStart, NotFoundError | ConflictError | ValidationError | TooManyRequestsError>
  > {
    const user = await this.users.findById(command.userId);
    if (!user || !isOAuthProviderName(command.provider)) {
      return err(oauthProviderNotFound());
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
    const linked = await this.identities.listByUser(user.id);
    if (linked.some((identity) => identity.provider === command.provider)) {
      return err(oauthAlreadyLinked());
    }
    return this.starter.start({ provider: command.provider, userId: user.id, locale: user.locale });
  }
}
