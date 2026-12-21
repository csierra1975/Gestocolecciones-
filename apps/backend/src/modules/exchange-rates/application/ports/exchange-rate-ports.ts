import type { DailyRates } from '../../domain/daily-rates.js';

/** Tipos publicados tal como llegan de la fuente, antes de validarlos. */
export interface PublishedRates {
  readonly date: string;
  readonly rates: readonly { readonly currency: string; readonly rate: string }[];
}

/**
 * Fuente externa de tipos de cambio de referencia (ADR 071): hoy, los tipos diarios del BCE.
 * Otra fuente sería otro adaptador.
 */
export interface ExchangeRateSource {
  /** Nombre corto que acompaña a cada conversión (`ecb`). */
  readonly source: string;
  /** Los últimos tipos publicados. Lanza si la fuente no responde o responde algo inválido. */
  latest(): Promise<PublishedRates>;
}

export const EXCHANGE_RATE_SOURCE = Symbol('ExchangeRateSource');

/** Histórico de los tipos de cada día: lo que se usó para convertir queda guardado. */
export interface ExchangeRateRepository {
  /** Guarda (o sustituye) los tipos de ese día y esa fuente. */
  save(rates: DailyRates): Promise<void>;
  /** Los tipos del día más reciente que haya, o null si aún no hay ninguno. */
  latest(): Promise<DailyRates | null>;
}

export const EXCHANGE_RATE_REPOSITORY = Symbol('ExchangeRateRepository');
