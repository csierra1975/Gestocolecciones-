/** Contadores de fallos de login y bloqueos temporales (Redis en producción). */
export interface LoginAttemptStore {
  /** Milisegundos de bloqueo pendientes para la clave (0 si no está bloqueada). */
  lockedForMs(key: string): Promise<number>;
  /** Suma un fallo y devuelve los fallos seguidos (se olvidan tras `windowMs` sin fallos). */
  registerFailure(key: string, windowMs: number): Promise<number>;
  lock(key: string, durationMs: number): Promise<void>;
  /** Olvida fallos y bloqueo (tras un login correcto). */
  clear(key: string): Promise<void>;
  /** Recuerda una clave durante `ttlMs` (una IP desde la que la cuenta ya entró bien). */
  trust(key: string, ttlMs: number): Promise<void>;
  isTrusted(key: string): Promise<boolean>;
}

export const LOGIN_ATTEMPT_STORE = Symbol('LoginAttemptStore');
