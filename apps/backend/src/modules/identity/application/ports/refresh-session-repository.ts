import type { RefreshSession, RevocationReason } from '../../domain/refresh-session.js';

export interface RefreshSessionRepository {
  save(session: RefreshSession): Promise<void>;
  findByHash(tokenHash: string): Promise<RefreshSession | null>;
  /**
   * Revoca un token solo si sigue vigente, en una única operación atómica. Devuelve false si
   * otra petición ya lo había revocado (p. ej. dos renovaciones simultáneas con el mismo token).
   */
  revokeIfActive(sessionId: string, now: Date, reason: RevocationReason): Promise<boolean>;
  /** Revoca los tokens aún vigentes de una familia (un login y sus rotaciones). */
  revokeFamily(familyId: string, now: Date, reason: RevocationReason): Promise<void>;
  /** Revoca todas las sesiones del usuario (p. ej. al cambiar la contraseña). */
  revokeAllForUser(userId: string, now: Date, reason: RevocationReason): Promise<void>;
}

export const REFRESH_SESSION_REPOSITORY = Symbol('RefreshSessionRepository');
