/** Ficha del catálogo pendiente de refrescar, con sus ids en los proveedores. */
export interface StaleCatalogEntry {
  readonly id: string;
  readonly refs: readonly { readonly provider: string; readonly externalId: string }[];
}

/** Lo que un proveedor da hoy de una obra. */
export interface CatalogSnapshot {
  readonly provider: string;
  readonly title: string;
  readonly url: string | null;
  readonly data: Readonly<Record<string, unknown>>;
}

/** Fichas del catálogo que el refresco en segundo plano mantiene al día (módulo catalog). */
export interface RefreshableCatalog {
  listStale(maxAgeDays: number, limit: number): Promise<StaleCatalogEntry[]>;
  /** Guarda lo que da hoy el proveedor; `null` si la obra ya no está en él. */
  refresh(entryId: string, snapshot: CatalogSnapshot | null): Promise<void>;
}

export const REFRESHABLE_CATALOG = Symbol('RefreshableCatalog');
