// API pública del módulo catalog: lo único que otros módulos pueden importar.
export { CatalogModule } from './catalog.module.js';
export { GetCatalogEntry } from './application/get-catalog-entry.use-case.js';
export { FindWorkSummaries } from './application/find-work-summaries.use-case.js';
export { releaseYearOf, type WorkSummary } from './domain/work-summary.js';
export { FindPlatform } from './application/find-platform.use-case.js';
export { ListPlatforms } from './application/list-platforms.use-case.js';
export { FindPlatformExternalId } from './application/find-platform-external-id.use-case.js';
export {
  ImportCatalogEntry,
  type ImportCatalogEntryCommand,
} from './application/import-catalog-entry.use-case.js';
export {
  FindCatalogEntriesByIdentifier,
  FindCatalogEntryByExternalRef,
  SearchCatalogEntries,
} from './application/search-catalog-entries.use-case.js';
export { ListStaleCatalogEntries } from './application/list-stale-catalog-entries.use-case.js';
export {
  RefreshCatalogEntry,
  type RefreshCatalogEntryCommand,
} from './application/refresh-catalog-entry.use-case.js';
export { CATALOG_ENTRY_REPOSITORY } from './application/ports/catalog-entry-repository.js';
export { ResolveExternalPlatforms } from './application/resolve-external-platforms.use-case.js';
export { PLATFORM_CATALOG } from './application/ports/platform-catalog.js';
export type { Platform, PlatformType } from './domain/platform.js';
export {
  CatalogEntry,
  normalizeTitle,
  type CatalogEntrySnapshot,
  type CatalogIdentifier,
  type ExternalReference,
} from './domain/catalog-entry.js';
export { CATALOG_OPERATIONS } from './interface/catalog.openapi.js';
