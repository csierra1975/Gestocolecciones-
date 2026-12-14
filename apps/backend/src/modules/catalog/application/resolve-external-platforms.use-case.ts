import type { PlatformCatalog } from './ports/platform-catalog.js';

/** Plataformas del catálogo que corresponden a ids de un proveedor; omite las desconocidas. */
export class ResolveExternalPlatforms {
  constructor(private readonly catalog: PlatformCatalog) {}

  execute(provider: string, externalIds: readonly string[]): Promise<readonly string[]> {
    return this.catalog.idsFromExternal(provider, externalIds);
  }
}
