import { createHash } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { z } from 'zod';
import type {
  OAuthAuthorizationRequest,
  OAuthCodeExchange,
  OAuthProfile,
  OAuthProvider,
} from '../application/ports/oauth-provider.js';

export const GOOGLE_AUTHORIZATION_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
export const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

export interface GoogleOAuthOptions {
  readonly clientId: string;
  readonly clientSecret: string;
  readonly fetch?: typeof fetch;
  /** Claves para verificar el ID token; por defecto, las públicas de Google (con caché). */
  readonly keys?: JWTVerifyGetKey;
  readonly timeoutMs?: number;
}

const tokenResponseSchema = z.object({ id_token: z.string().min(1).max(8192) });

const idTokenClaimsSchema = z.object({
  sub: z.string().min(1).max(255),
  nonce: z.string(),
  email: z.string().max(320).optional(),
  email_verified: z.boolean().optional(),
});

/**
 * Login con Google por OpenID Connect: flujo de código con PKCE (S256) y `nonce`. El ID token
 * llega del endpoint de tokens por TLS y además se verifica su firma con las claves públicas
 * de Google, el emisor, la audiencia (nuestro client id), la caducidad y el `nonce`. Los datos
 * de Google son no confiables: se validan con Zod.
 */
export class GoogleOAuthProvider implements OAuthProvider {
  readonly name = 'google' as const;
  private readonly logger = new Logger(GoogleOAuthProvider.name);
  private readonly fetch: typeof fetch;
  private readonly keys: JWTVerifyGetKey;
  private readonly timeoutMs: number;

  constructor(private readonly options: GoogleOAuthOptions) {
    this.fetch = options.fetch ?? globalThis.fetch;
    this.keys = options.keys ?? createRemoteJWKSet(new URL(GOOGLE_JWKS_URL));
    this.timeoutMs = options.timeoutMs ?? 5_000;
  }

  authorizationUrl(request: OAuthAuthorizationRequest): string {
    const url = new URL(GOOGLE_AUTHORIZATION_URL);
    url.search = new URLSearchParams({
      client_id: this.options.clientId,
      redirect_uri: request.redirectUri,
      response_type: 'code',
      scope: 'openid email',
      state: request.state,
      nonce: request.nonce,
      code_challenge: codeChallenge(request.codeVerifier),
      code_challenge_method: 'S256',
      prompt: 'select_account',
    }).toString();
    return url.toString();
  }

  async exchangeCode(exchange: OAuthCodeExchange): Promise<OAuthProfile | null> {
    const response = await this.fetch(GOOGLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'authorization_code',
        code: exchange.code,
        code_verifier: exchange.codeVerifier,
        redirect_uri: exchange.redirectUri,
        client_id: this.options.clientId,
        client_secret: this.options.clientSecret,
      }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (response.status >= 500) {
      throw new Error(`Google respondió ${response.status}`);
    }
    if (!response.ok) {
      // Código caducado, ya usado o PKCE que no cuadra: fallo de esta vuelta, no del servicio.
      this.logger.warn(`Google rechazó el canje del código (${response.status})`);
      return null;
    }
    const body = tokenResponseSchema.safeParse(await response.json());
    if (!body.success) {
      return null;
    }
    try {
      const { payload } = await jwtVerify(body.data.id_token, this.keys, {
        issuer: GOOGLE_ISSUERS,
        audience: this.options.clientId,
        algorithms: ['RS256'],
      });
      const claims = idTokenClaimsSchema.safeParse(payload);
      if (!claims.success || claims.data.nonce !== exchange.nonce) {
        return null;
      }
      return {
        subject: claims.data.sub,
        email: claims.data.email ?? null,
        emailVerified: claims.data.email_verified === true,
      };
    } catch {
      this.logger.warn('ID token de Google no válido');
      return null;
    }
  }
}

/** `code_challenge` de PKCE con S256 (RFC 7636). */
export function codeChallenge(verifier: string): string {
  return createHash('sha256').update(verifier, 'ascii').digest('base64url');
}
