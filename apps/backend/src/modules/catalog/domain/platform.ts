/** Tipo de plataforma: sobremesa, portátil, híbrida, ordenador u otra. */
export const PLATFORM_TYPES = ['console', 'handheld', 'hybrid', 'pc', 'other'] as const;
export type PlatformType = (typeof PLATFORM_TYPES)[number];

/**
 * Plataforma del catálogo compartido. El id interno es estable: los ítems lo referencian y
 * no cambia aunque cambie el proveedor de metadatos del que se sincroniza.
 */
export interface Platform {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly manufacturer: string;
  readonly generation: number | null;
  readonly platformType: PlatformType;
}
