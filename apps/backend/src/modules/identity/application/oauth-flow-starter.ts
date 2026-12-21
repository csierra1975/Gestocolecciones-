import { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { Locale } from '../domain/user.js';
import type { OAuthProviders } from './oauth-providers.js';
import type { OpaqueTokenGenerator } from './ports/opaque-token-generator.js';
import type { OAuthStateStore } from './ports/oauth-state-store.js';

/** Tiempo para elegir cuenta en el proveedor y volver. */
export const OAUTH_FLOW_TTL_MS = 10 * 60 * 1000;

export interface OAuthFlowStart {
  /** Adonde se manda el navegador. */
  readonly authorizationUrl: string;
  /** Valor de la cookie que ata el flujo a este navegador (en claro solo aquí). */
  readonly browserBinding: string;
}

export const oauthProviderNotFound = () => new NotFoundError('oauth_provider_not_found');

/** URL de vuelta de cada proveedor: la API bajo el mismo dominio que la web. */
export const oauthCallbackUrl = (appUrl: string, provider: string): string =>
  `${appUrl.replace(/\/+$/, '')}/api/v1/auth/oauth/${provider}/callback`;

/**
 * Prepara la ida al proveedor: `state`, `nonce` y verificador PKCE aleatorios, guardados en
 * el servidor junto al hash de una cookie del navegador. Así la vuelta solo vale en el mismo
 * navegador que empezó (sin CSRF de login) y una sola vez.
 */
export class OAuthFlowStarter {
  constructor(
    private readonly providers: OAuthProviders,
    private readonly states: OAuthStateStore,
    private readonly generator: OpaqueTokenGenerator,
    private readonly appUrl: string,
  ) {}

  async start(params: {
    provider: string;
    userId: string | null;
    locale: Locale;
  }): Promise<Result<OAuthFlowStart, NotFoundError>> {
    const provider = this.providers.get(params.provider);
    if (!provider) {
      return err(oauthProviderNotFound());
    }
    const state = this.generator.generate().token;
    const nonce = this.generator.generate().token;
    const codeVerifier = this.generator.generate().token;
    const binding = this.generator.generate();
    await this.states.save(
      state,
      {
        provider: provider.name,
        userId: params.userId,
        nonce,
        codeVerifier,
        browserBindingHash: binding.hash,
        locale: params.locale,
      },
      OAUTH_FLOW_TTL_MS,
    );
    const authorizationUrl = provider.authorizationUrl({
      state,
      nonce,
      codeVerifier,
      redirectUri: oauthCallbackUrl(this.appUrl, provider.name),
    });
    return ok({ authorizationUrl, browserBinding: binding.token });
  }
}
