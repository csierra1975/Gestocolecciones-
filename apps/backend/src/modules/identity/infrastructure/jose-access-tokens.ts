import {
  exportPKCS8,
  exportSPKI,
  generateKeyPair,
  importPKCS8,
  importSPKI,
  jwtVerify,
  SignJWT,
  type CryptoKey,
} from 'jose';
import type {
  AccessTokenIssuer,
  AccessTokenVerifier,
  AuthPrincipal,
  IssuedAccessToken,
} from '../application/ports/access-token.js';
import { USER_ROLES, type UserRole } from '../domain/user.js';

const ALGORITHM = 'EdDSA';
const TOKEN_TYPE = 'at+jwt';
export const ACCESS_TOKEN_AUDIENCE = 'gestocolecciones-api';

export interface AccessTokenKeys {
  readonly privateKey: CryptoKey;
  readonly publicKey: CryptoKey;
}

export interface JoseAccessTokenOptions {
  readonly keys: AccessTokenKeys;
  readonly issuer: string;
  readonly ttlSeconds: number;
  /** Margen de reloj aceptado entre instancias al verificar. */
  readonly clockToleranceSeconds?: number;
}

/**
 * Tokens de acceso JWT firmados con Ed25519 (EdDSA, RFC 8037), con `typ: at+jwt`
 * (RFC 9068), emisor y audiencia fijos. Solo se acepta EdDSA al verificar.
 */
export class JoseAccessTokens implements AccessTokenIssuer, AccessTokenVerifier {
  constructor(private readonly options: JoseAccessTokenOptions) {}

  async issue(principal: AuthPrincipal, now: Date): Promise<IssuedAccessToken> {
    const issuedAt = Math.floor(now.getTime() / 1000);
    const expiresAt = issuedAt + this.options.ttlSeconds;
    const token = await new SignJWT({ role: principal.role })
      .setProtectedHeader({ alg: ALGORITHM, typ: TOKEN_TYPE })
      .setSubject(principal.userId)
      .setIssuer(this.options.issuer)
      .setAudience(ACCESS_TOKEN_AUDIENCE)
      .setIssuedAt(issuedAt)
      .setExpirationTime(expiresAt)
      .sign(this.options.keys.privateKey);
    return { token, expiresAt: new Date(expiresAt * 1000) };
  }

  async verify(token: string): Promise<AuthPrincipal | null> {
    try {
      const { payload } = await jwtVerify(token, this.options.keys.publicKey, {
        algorithms: [ALGORITHM],
        typ: TOKEN_TYPE,
        issuer: this.options.issuer,
        audience: ACCESS_TOKEN_AUDIENCE,
        clockTolerance: this.options.clockToleranceSeconds ?? 5,
        requiredClaims: ['sub', 'exp', 'iat'],
      });
      const role = payload['role'];
      if (typeof payload.sub !== 'string' || !isRole(role)) {
        return null;
      }
      return { userId: payload.sub, role };
    } catch {
      return null;
    }
  }
}

function isRole(value: unknown): value is UserRole {
  return typeof value === 'string' && (USER_ROLES as readonly string[]).includes(value);
}

/**
 * Carga las claves Ed25519 en PEM (PKCS#8 la privada y SPKI la pública). Acepta el PEM tal
 * cual, con `\n` escapados (habitual en variables de entorno) o codificado en base64.
 */
export async function importAccessTokenKeys(
  privatePem: string,
  publicPem: string,
): Promise<AccessTokenKeys> {
  return {
    privateKey: await importPKCS8(normalizePem(privatePem), ALGORITHM),
    publicKey: await importSPKI(normalizePem(publicPem), ALGORITHM),
  };
}

/** Par de claves efímero para desarrollo y tests: las sesiones no sobreviven a un reinicio. */
export async function generateAccessTokenKeys(): Promise<AccessTokenKeys> {
  return generateKeyPair(ALGORITHM, { crv: 'Ed25519', extractable: true });
}

/** Útil para generar las variables de entorno de producción. */
export async function exportAccessTokenKeys(
  keys: AccessTokenKeys,
): Promise<{ privatePem: string; publicPem: string }> {
  return {
    privatePem: await exportPKCS8(keys.privateKey),
    publicPem: await exportSPKI(keys.publicKey),
  };
}

function normalizePem(value: string): string {
  const trimmed = value.trim();
  if (trimmed.includes('-----BEGIN')) {
    return trimmed.replace(/\\n/g, '\n');
  }
  return Buffer.from(trimmed, 'base64').toString('utf8');
}
