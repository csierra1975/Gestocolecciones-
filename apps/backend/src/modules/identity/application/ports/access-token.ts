import type { UserRole } from '../../domain/user.js';

/** Identidad autenticada que viaja en el token de acceso. */
export interface AuthPrincipal {
  readonly userId: string;
  readonly role: UserRole;
}

export interface IssuedAccessToken {
  readonly token: string;
  readonly expiresAt: Date;
}

/** Emite tokens de acceso de vida corta (JWT firmado con EdDSA en producción). */
export interface AccessTokenIssuer {
  issue(principal: AuthPrincipal, now: Date): Promise<IssuedAccessToken>;
}

/** Valida un token de acceso. Devuelve `null` si no es válido o ha caducado. */
export interface AccessTokenVerifier {
  verify(token: string): Promise<AuthPrincipal | null>;
}

export const ACCESS_TOKEN_ISSUER = Symbol('AccessTokenIssuer');
export const ACCESS_TOKEN_VERIFIER = Symbol('AccessTokenVerifier');
