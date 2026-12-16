import type { NotFoundError } from '../../../../shared-kernel/domain/domain-error.js';
import type { Result } from '../../../../shared-kernel/domain/result.js';
import type { PriceSample, PriceSource } from '../../domain/market-estimate.js';
import type { MarketSnapshot, ValuedItem } from '../../domain/value-history.js';

/**
 * Fuente de precios de mercado (ADR 062): lo pagado por la comunidad, los Vendo cerrados del
 * tablón y, solo con licencia que permita mostrarlos, un proveedor externo.
 */
export interface MarketPriceProvider {
  readonly source: PriceSource;
  samples(since: Date): Promise<readonly PriceSample[]>;
}

export const MARKET_PRICE_PROVIDERS = Symbol('MarketPriceProviders');

/** Instantáneas semanales de las estimaciones. */
export interface MarketSnapshotRepository {
  /** Sustituye las instantáneas de esa semana por estas. */
  replaceWeek(takenAt: Date, snapshots: readonly MarketSnapshot[]): Promise<void>;
  /**
   * Instantáneas de esas fichas en esa moneda desde `since`, por semana y, dentro de cada
   * semana, primero las de la ficha en cualquier plataforma.
   */
  history(
    catalogEntryIds: readonly string[],
    currency: string,
    since: Date,
  ): Promise<MarketSnapshot[]>;
}

export const MARKET_SNAPSHOT_REPOSITORY = Symbol('MarketSnapshotRepository');

/** Ítems propios para valorarlos (lo sabe `collections`). */
export interface ValuationItems {
  collection(
    userId: string,
    collectionId: string,
  ): Promise<Result<{ currency: string; items: readonly ValuedItem[] }, NotFoundError>>;
  item(
    userId: string,
    collectionId: string,
    itemId: string,
  ): Promise<Result<{ currency: string; item: ValuedItem }, NotFoundError>>;
}

export const VALUATION_ITEMS = Symbol('ValuationItems');
