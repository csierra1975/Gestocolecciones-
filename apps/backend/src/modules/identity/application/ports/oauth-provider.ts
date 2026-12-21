import type { OAuthProviderName } from '../../domain/oauth-identity.js';

export interface OAuthAuthorizationRequest {
  readonly state: string;
  readonly nonce: string;
  /** El adaptador calcula el `code_challenge` (S256) a partir de él. */
  readonly codeVerifier: string;
  readonly redirectUri: string;
}

export interface OAuthCodeExchange {
  readonly code: string;
  readonly codeVerifier: string;
  readonly redirectUri: string;
  /** El ID token tiene que traer este mismo `nonce`. */
  readonly nonce: string;
}

/** Lo que se sabe de la persona tras verificar el ID token. */
export interface OAuthProfile {
  readonly subject: string;
  readonly email: string | null;
  readonly emailVerified: boolean;
}

/** Proveedor OpenID Connect con flujo de código y PKCE. */
export interface OAuthProvider {
  readonly name: OAuthProviderName;
  authorizationUrl(request: OAuthAuthorizationRequest): string;
  /**
   * Canjea el código y verifica el ID token (firma, emisor, audiencia, caducidad y nonce).
   * Devuelve `null` si algo no cuadra; solo lanza si el proveedor no responde.
   */
  exchangeCode(exchange: OAuthCodeExchange): Promise<OAuthProfile | null>;
}

/** Los proveedores configurados (sin credenciales, un proveedor no se registra). */
export const OAUTH_PROVIDERS = Symbol('OAuthProviders');
