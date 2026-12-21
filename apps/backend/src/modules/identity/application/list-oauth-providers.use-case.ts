import type { OAuthProviderName } from '../domain/oauth-identity.js';
import type { OAuthProviders } from './oauth-providers.js';

/** Proveedores de login social configurados en este despliegue (la web solo enseña esos). */
export class ListOAuthProviders {
  constructor(private readonly providers: OAuthProviders) {}

  execute(): OAuthProviderName[] {
    return this.providers.names();
  }
}
