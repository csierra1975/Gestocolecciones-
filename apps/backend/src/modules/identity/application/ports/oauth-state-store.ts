import type { Locale } from '../../domain/user.js';
import type { OAuthProviderName } from '../../domain/oauth-identity.js';

/** Un inicio de sesión o una vinculación a medias, a la espera de la vuelta del proveedor. */
export interface PendingOAuthFlow {
  readonly provider: OAuthProviderName;
  /** `null`: entrar o crear cuenta. Un id: vincular el proveedor a esa cuenta. */
  readonly userId: string | null;
  readonly nonce: string;
  readonly codeVerifier: string;
  /** Hash del valor de la cookie del navegador que empezó el flujo. */
  readonly browserBindingHash: string;
  readonly locale: Locale;
}

/** Flujos OAuth pendientes por `state`, de un solo uso y con caducidad. */
export interface OAuthStateStore {
  save(state: string, flow: PendingOAuthFlow, ttlMs: number): Promise<void>;
  /** Lo devuelve y lo borra a la vez: un `state` no se puede usar dos veces. */
  take(state: string): Promise<PendingOAuthFlow | null>;
}

export const OAUTH_STATE_STORE = Symbol('OAuthStateStore');
