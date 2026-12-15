import type { MetadataProviderId } from '../../domain/game-metadata.js';

/**
 * Traducción entre las plataformas del catálogo (ids internos estables) y sus ids en cada
 * proveedor. Los adaptadores la usan para filtrar por plataforma y para devolver
 * `platformIds` internos; las plataformas sin equivalencia se omiten.
 */
export interface PlatformMapping {
  toExternal(provider: MetadataProviderId, platformId: string): Promise<string | null>;
  toInternal(
    provider: MetadataProviderId,
    externalIds: readonly string[],
  ): Promise<readonly string[]>;
}

export const PLATFORM_MAPPING = Symbol('PlatformMapping');
