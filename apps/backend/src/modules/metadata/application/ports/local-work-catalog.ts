import type { ProviderWork, ProviderWorkDetails } from '../../domain/work-metadata.js';
import type { WorkQuery } from '../../domain/work-query.js';

/**
 * Obras que ya están en nuestro catálogo compartido (alguien las dio de alta antes). Se
 * consultan antes que los proveedores externos para no gastar su cuota.
 */
export interface LocalWorkCatalog {
  /** Obras del tipo cuyo título se parece mucho al buscado y que cumplen los filtros. */
  search(query: WorkQuery): Promise<readonly ProviderWork[]>;
  /** La ficha ya catalogada de una obra de un proveedor, si existe y es de ese tipo. */
  details(
    typeId: string,
    provider: string,
    externalId: string,
  ): Promise<ProviderWorkDetails | null>;
}

export const LOCAL_WORK_CATALOG = Symbol('LocalWorkCatalog');
