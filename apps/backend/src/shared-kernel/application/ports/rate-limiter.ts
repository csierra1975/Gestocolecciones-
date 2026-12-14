export interface RateLimitDecision {
  readonly allowed: boolean;
  /** Cuánto falta para que se reinicie la ventana (0 si no hay límite activo). */
  readonly retryAfterMs: number;
}

/**
 * Puerto de rate limiting por ventana fija: cuenta un uso de `key` y dice si supera
 * `limit` en la ventana actual. Redis en producción, memoria en tests.
 */
export interface RateLimiter {
  hit(key: string, limit: number, windowMs: number): Promise<RateLimitDecision>;
}

export const RATE_LIMITER = Symbol('RateLimiter');
