import type { Platform } from '../domain/platform.js';
import type { PlatformCatalog } from './ports/platform-catalog.js';

/** Catálogo de plataformas (GET /platforms). */
export class ListPlatforms {
  constructor(private readonly catalog: PlatformCatalog) {}

  execute(): Promise<readonly Platform[]> {
    return this.catalog.list();
  }
}
