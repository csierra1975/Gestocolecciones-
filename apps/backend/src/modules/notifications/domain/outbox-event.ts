export const MAX_OUTBOX_ATTEMPTS = 5;
/** Cuánto se reserva un evento mientras un proceso lo trata; pasado ese tiempo se reintenta. */
export const OUTBOX_LOCK_MS = 30_000;

export interface OutboxEvent {
  readonly id: string;
  readonly type: string;
  /** El evento de dominio serializado (las fechas, en ISO). */
  readonly payload: unknown;
  readonly createdAt: Date;
  readonly attempts: number;
}

/** Espera antes de reintentar un evento que falló: crece con los intentos. */
export const retryDelayMs = (attempts: number): number => attempts * 5_000;
