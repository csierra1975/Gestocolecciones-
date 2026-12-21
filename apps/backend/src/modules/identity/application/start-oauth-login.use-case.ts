import type { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import type { Result } from '../../../shared-kernel/domain/result.js';
import type { Locale } from '../domain/user.js';
import type { OAuthFlowStart, OAuthFlowStarter } from './oauth-flow-starter.js';

/** Entrar (o crear la cuenta) con un proveedor externo: primer paso, la ida al proveedor. */
export class StartOAuthLogin {
  constructor(private readonly starter: OAuthFlowStarter) {}

  execute(command: {
    provider: string;
    locale: Locale;
  }): Promise<Result<OAuthFlowStart, NotFoundError>> {
    return this.starter.start({ ...command, userId: null });
  }
}
