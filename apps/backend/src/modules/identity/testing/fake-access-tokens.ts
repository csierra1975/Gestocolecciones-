import type {
  AccessTokenIssuer,
  AccessTokenVerifier,
  AuthPrincipal,
  IssuedAccessToken,
} from '../application/ports/access-token.js';
import { USER_ROLES, type UserRole } from '../domain/user.js';

/** Tokens legibles `access.<userId>.<role>` para tests de casos de uso. */
export class FakeAccessTokens implements AccessTokenIssuer, AccessTokenVerifier {
  constructor(private readonly ttlMs = 15 * 60 * 1000) {}

  issue(principal: AuthPrincipal, now: Date): Promise<IssuedAccessToken> {
    return Promise.resolve({
      token: `access.${principal.userId}.${principal.role}`,
      expiresAt: new Date(now.getTime() + this.ttlMs),
    });
  }

  verify(token: string): Promise<AuthPrincipal | null> {
    const [prefix, userId, role] = token.split('.');
    if (prefix !== 'access' || !userId || !(USER_ROLES as readonly string[]).includes(role ?? '')) {
      return Promise.resolve(null);
    }
    return Promise.resolve({ userId, role: role as UserRole });
  }
}
