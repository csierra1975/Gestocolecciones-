import type { AdType } from '@gestocolecciones/contracts';
import type { Ad } from '../../domain/ad.js';

export interface Cursor {
  /** Fecha ISO de alta del último anuncio de la página. */
  readonly value: string;
  readonly id: string;
}

export interface Page<T> {
  readonly items: readonly T[];
  readonly next: Cursor | null;
}

export interface AdFilter {
  readonly type?: AdType | undefined;
  readonly catalogEntryId?: string | undefined;
  /** Texto contenido en el título, sin distinguir mayúsculas. */
  readonly q?: string | undefined;
}

/** Puerto de persistencia de anuncios. */
export interface AdRepository {
  insert(ad: Ad): Promise<void>;
  findById(id: string): Promise<Ad | null>;
  /** Guarda solo si la versión almacenada es la anterior (bloqueo optimista). */
  update(ad: Ad): Promise<boolean>;
  deleteOwned(id: string, ownerId: string): Promise<boolean>;
  /** Cuántos anuncios abiertos y sin caducar tiene la persona. */
  countOpenBy(ownerId: string, now: Date): Promise<number>;
  /** Anuncios abiertos y sin caducar, del más reciente al más antiguo. */
  pageOpen(filter: AdFilter, now: Date, limit: number, after?: Cursor): Promise<Page<Ad>>;
  /** Todos los anuncios de la persona, abiertos o cerrados. */
  pageByOwner(ownerId: string, limit: number, after?: Cursor): Promise<Page<Ad>>;
  /** Precios de los anuncios Vendo cerrados desde `since` y ligados a una ficha (ADR 062). */
  closedSalePrices(since: Date): Promise<readonly ClosedSalePrice[]>;
}

/** Lo que pedía un anuncio Vendo ya cerrado. Lo agrega valuation. */
export interface ClosedSalePrice {
  readonly catalogEntryId: string;
  readonly ownerId: string;
  readonly amountMinor: number;
  readonly currency: string;
}

export const AD_REPOSITORY = Symbol('AdRepository');
