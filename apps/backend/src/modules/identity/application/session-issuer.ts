import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import { RefreshSession, type SessionClient } from '../domain/refresh-session.js';
import type { User } from '../domain/user.js';
import type { AccessTokenIssuer } from './ports/access-token.js';
import type { OpaqueTokenGenerator } from './ports/opaque-token-generator.js';
import type { RefreshSessionRepository } from './ports/refresh-session-repository.js';

export interface SessionUser {
  readonly id: string;
  readonly email: string;
  readonly role: User['role'];
  readonly locale: User['locale'];
  readonly emailVerified: boolean;
}

/** Lo que recibe el cliente al iniciar o renovar sesión. */
export interface SessionTokens {
  readonly accessToken: string;
  readonly accessTokenExpiresAt: Date;
  /** En claro solo aquí: la capa HTTP lo pone en una cookie HttpOnly. */
  readonly refreshToken: string;
  readonly refreshTokenExpiresAt: Date;
  readonly user: SessionUser;
}

export const toSessionUser = (user: User): SessionUser => ({
  id: user.id,
  email: user.email.value,
  role: user.role,
  locale: user.locale,
  emailVerified: user.isEmailVerified,
});

/** Emite el par de tokens: uno nuevo (login) o el sucesor de uno rotado (refresh). */
export class SessionIssuer {
  constructor(
    private readonly sessions: RefreshSessionRepository,
    private readonly accessTokens: AccessTokenIssuer,
    private readonly generator: OpaqueTokenGenerator,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly refreshTtlMs: number,
  ) {}

  async start(user: User, client: SessionClient): Promise<SessionTokens> {
    const now = this.clock.now();
    const { token, hash } = this.generator.generate();
    const session = RefreshSession.start({
      id: this.ids.next(),
      userId: user.id,
      tokenHash: hash,
      ttlMs: this.refreshTtlMs,
      now,
      client,
    });
    await this.sessions.save(session);
    return this.tokensFor(user, session, token, now);
  }

  /**
   * Emite el sucesor de `current`. Devuelve null si otra petición ya lo había rotado entre la
   * lectura y ahora: quien llama lo trata como una reutilización.
   */
  async rotate(
    user: User,
    current: RefreshSession,
    client: SessionClient,
  ): Promise<SessionTokens | null> {
    const now = this.clock.now();
    if (!(await this.sessions.revokeIfActive(current.id, now, 'rotated'))) {
      return null;
    }
    const { token, hash } = this.generator.generate();
    const next = current.rotate({
      id: this.ids.next(),
      tokenHash: hash,
      ttlMs: this.refreshTtlMs,
      now,
      client,
    });
    await this.sessions.save(next);
    return this.tokensFor(user, next, token, now);
  }

  private async tokensFor(
    user: User,
    session: RefreshSession,
    refreshToken: string,
    now: Date,
  ): Promise<SessionTokens> {
    const access = await this.accessTokens.issue({ userId: user.id, role: user.role }, now);
    return {
      accessToken: access.token,
      accessTokenExpiresAt: access.expiresAt,
      refreshToken,
      refreshTokenExpiresAt: session.expiresAt,
      user: toSessionUser(user),
    };
  }
}
