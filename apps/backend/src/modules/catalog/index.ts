// API pública del módulo catalog: lo único que otros módulos pueden importar.
export { CatalogModule } from './catalog.module.js';
export { FindPlatform } from './application/find-platform.use-case.js';
export { PLATFORM_CATALOG } from './application/ports/platform-catalog.js';
export type { Platform, PlatformType } from './domain/platform.js';
export { CATALOG_OPERATIONS } from './interface/catalog.openapi.js';
