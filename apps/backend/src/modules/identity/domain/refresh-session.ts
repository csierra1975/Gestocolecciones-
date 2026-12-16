export const REVOCATION_REASONS = [
  'rotated',
  'logout',
  'reuse_detected',
  'password_changed',
  'account_unavailable',
  'role_changed',
] as const;
export type RevocationReason = (typeof REVOCATION_REASONS)[number];

export interface RefreshSessionProps {
  readonly id: string;
  readonly userId: string;
  /** Todas las rotaciones de un mismo login comparten familia. */
  readonly familyId: string;
  readonly tokenHash: string;
  readonly expiresAt: Date;
  readonly createdAt: Date;
  readonly revokedAt: Date | null;
  readonly revokedReason: RevocationReason | null;
  readonly userAgent: string | null;
  readonly ip: string | null;
}

export interface SessionClient {
  readonly userAgent: string | null;
  readonly ip: string | null;
}

/**
 * Un refresh token emitido (opaco, solo se guarda su hash). Rota en cada uso: el usado queda
 * revocado como `rotated`; si alguien vuelve a presentar uno rotado, es una reutilización
 * (probable robo) y se revoca toda la familia.
 */
export class RefreshSession {
  private constructor(private props: RefreshSessionProps) {}

  static start(params: {
    id: string;
    userId: string;
    tokenHash: string;
    ttlMs: number;
    now: Date;
    client: SessionClient;
  }): RefreshSession {
    return new RefreshSession({
      id: params.id,
      userId: params.userId,
      familyId: params.id,
      tokenHash: params.tokenHash,
      expiresAt: new Date(params.now.getTime() + params.ttlMs),
      createdAt: params.now,
      revokedAt: null,
      revokedReason: null,
      userAgent: params.client.userAgent,
      ip: params.client.ip,
    });
  }

  static restore(props: RefreshSessionProps): RefreshSession {
    return new RefreshSession({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get userId(): string {
    return this.props.userId;
  }

  get familyId(): string {
    return this.props.familyId;
  }

  get revokedReason(): RevocationReason | null {
    return this.props.revokedReason;
  }

  get expiresAt(): Date {
    return this.props.expiresAt;
  }

  isActive(now: Date): boolean {
    return this.props.revokedAt === null && now.getTime() < this.props.expiresAt.getTime();
  }

  /** Presentar un token ya rotado indica que alguien más lo tiene. */
  get wasRotated(): boolean {
    return this.props.revokedReason === 'rotated';
  }

  /** Revoca este token y devuelve su sucesor en la misma familia. */
  rotate(params: {
    id: string;
    tokenHash: string;
    ttlMs: number;
    now: Date;
    client: SessionClient;
  }): RefreshSession {
    this.revoke(params.now, 'rotated');
    return new RefreshSession({
      id: params.id,
      userId: this.props.userId,
      familyId: this.props.familyId,
      tokenHash: params.tokenHash,
      expiresAt: new Date(params.now.getTime() + params.ttlMs),
      createdAt: params.now,
      revokedAt: null,
      revokedReason: null,
      userAgent: params.client.userAgent,
      ip: params.client.ip,
    });
  }

  revoke(now: Date, reason: RevocationReason): void {
    if (this.props.revokedAt !== null) {
      return;
    }
    this.props = { ...this.props, revokedAt: now, revokedReason: reason };
  }

  toSnapshot(): RefreshSessionProps {
    return { ...this.props };
  }
}
