import type { PlatformCatalog } from '../application/ports/platform-catalog.js';
import type { Platform } from '../domain/platform.js';
import { comparePlatforms } from '../domain/platform-order.js';

/** Catálogo en memoria para tests de casos de uso y e2e. */
export class InMemoryPlatformCatalog implements PlatformCatalog {
  private readonly platforms: Platform[];

  /**
   * @param externalRefs ids por proveedor: `{ igdb: { [platformId]: externalId } }`.
   */
  constructor(
    platforms: readonly Platform[] = [],
    private readonly externalRefs: Readonly<Record<string, Readonly<Record<string, string>>>> = {},
  ) {
    this.platforms = [...platforms];
  }

  list(): Promise<readonly Platform[]> {
    return Promise.resolve([...this.platforms].sort(comparePlatforms));
  }

  findById(id: string): Promise<Platform | null> {
    return Promise.resolve(this.platforms.find((p) => p.id === id) ?? null);
  }

  externalIdOf(provider: string, platformId: string): Promise<string | null> {
    return Promise.resolve(this.externalRefs[provider]?.[platformId] ?? null);
  }

  idsFromExternal(provider: string, externalIds: readonly string[]): Promise<readonly string[]> {
    const refs = Object.entries(this.externalRefs[provider] ?? {});
    return Promise.resolve(
      externalIds.flatMap((externalId) =>
        refs.filter(([, id]) => id === externalId).map(([platformId]) => platformId),
      ),
    );
  }
}
