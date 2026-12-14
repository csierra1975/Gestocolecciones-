import type { PlatformCatalog } from '../application/ports/platform-catalog.js';
import type { Platform } from '../domain/platform.js';
import { comparePlatforms } from '../domain/platform-order.js';

/** Catálogo en memoria para tests de casos de uso y e2e. */
export class InMemoryPlatformCatalog implements PlatformCatalog {
  private readonly platforms: Platform[];

  constructor(platforms: readonly Platform[] = []) {
    this.platforms = [...platforms];
  }

  list(): Promise<readonly Platform[]> {
    return Promise.resolve([...this.platforms].sort(comparePlatforms));
  }

  findById(id: string): Promise<Platform | null> {
    return Promise.resolve(this.platforms.find((p) => p.id === id) ?? null);
  }
}
