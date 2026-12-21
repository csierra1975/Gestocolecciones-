import type {
  OAuthAuthorizationRequest,
  OAuthCodeExchange,
  OAuthProfile,
  OAuthProvider,
} from '../application/ports/oauth-provider.js';

/**
 * Proveedor de pega: cada código canjeable se registra antes con el perfil que devolverá. Un
 * código desconocido, un verificador PKCE o una URL de vuelta distintos dan `null`, como un
 * proveedor real.
 */
export class FakeOAuthProvider implements OAuthProvider {
  readonly name = 'google' as const;
  readonly requests: OAuthAuthorizationRequest[] = [];
  readonly exchanges: OAuthCodeExchange[] = [];
  unavailable = false;
  private readonly codes = new Map<
    string,
    { profile: OAuthProfile; request: OAuthAuthorizationRequest }
  >();

  authorizationUrl(request: OAuthAuthorizationRequest): string {
    this.requests.push(request);
    const params = new URLSearchParams({ state: request.state, redirect_uri: request.redirectUri });
    return `https://accounts.example.com/authorize?${params.toString()}`;
  }

  /** Simula que la persona elige cuenta: el código que el proveedor devolvería con ese `state`. */
  approve(state: string, profile: OAuthProfile): string {
    const request = this.requests.find((candidate) => candidate.state === state);
    if (!request) {
      throw new Error(`state desconocido: ${state}`);
    }
    const code = `code-${String(this.codes.size + 1)}`;
    this.codes.set(code, { profile, request });
    return code;
  }

  exchangeCode(exchange: OAuthCodeExchange): Promise<OAuthProfile | null> {
    this.exchanges.push(exchange);
    if (this.unavailable) {
      return Promise.reject(new Error('proveedor caído'));
    }
    const entry = this.codes.get(exchange.code);
    this.codes.delete(exchange.code);
    const matches =
      entry !== undefined &&
      entry.request.codeVerifier === exchange.codeVerifier &&
      entry.request.redirectUri === exchange.redirectUri &&
      entry.request.nonce === exchange.nonce;
    return Promise.resolve(matches ? entry.profile : null);
  }

  /** Último `state` que se mandó al proveedor. */
  lastState(): string {
    const last = this.requests.at(-1);
    if (!last) {
      throw new Error('no se ha iniciado ningún flujo');
    }
    return last.state;
  }
}
