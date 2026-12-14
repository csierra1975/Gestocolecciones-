import type { PlatformCatalog } from './ports/platform-catalog.js';

/** Id de una plataforma del catálogo en un proveedor externo (para filtrar búsquedas). */
export class FindPlatformExternalId {
  constructor(private readonly catalog: PlatformCatalog) {}

  execute(provider: string, platformId: string): Promise<string | null> {
    return this.catalog.externalIdOf(provider, platformId);
  }
}
