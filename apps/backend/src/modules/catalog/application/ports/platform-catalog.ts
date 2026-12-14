import type { Platform } from '../../domain/platform.js';

/** Lectura del catálogo de plataformas. */
export interface PlatformCatalog {
  /** Todas las plataformas, ordenadas por fabricante, generación y nombre. */
  list(): Promise<readonly Platform[]>;
  findById(id: string): Promise<Platform | null>;
}

export const PLATFORM_CATALOG = Symbol('PlatformCatalog');
