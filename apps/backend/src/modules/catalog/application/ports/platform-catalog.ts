import type { Platform } from '../../domain/platform.js';

/** Lectura del catálogo de plataformas. */
export interface PlatformCatalog {
  /** Todas las plataformas, ordenadas por fabricante, generación y nombre. */
  list(): Promise<readonly Platform[]>;
  findById(id: string): Promise<Platform | null>;
  /** Id de la plataforma en un proveedor externo (`igdb`, `rawg`...), si se conoce. */
  externalIdOf(provider: string, platformId: string): Promise<string | null>;
  /** Plataformas internas que corresponden a ids de un proveedor; las desconocidas se omiten. */
  idsFromExternal(provider: string, externalIds: readonly string[]): Promise<readonly string[]>;
}

export const PLATFORM_CATALOG = Symbol('PlatformCatalog');
