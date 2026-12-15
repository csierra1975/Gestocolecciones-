/** Pide que se procese el outbox pronto (y, en producción, de vez en cuando por si algo falló). */
export interface OutboxScheduler {
  kick(): void;
}

export const OUTBOX_SCHEDULER = Symbol('OutboxScheduler');
