/** Traduce el slug de una plataforma del catálogo (`ps2`) a su id interno. */
export interface PlatformSlugs {
  idOf(slug: string): Promise<string | null>;
}

export const PLATFORM_SLUGS = Symbol('PlatformSlugs');
