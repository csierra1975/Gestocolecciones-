import { Module } from '@nestjs/common';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import {
  ID_GENERATOR,
  type IdGenerator,
} from '../../shared-kernel/application/ports/id-generator.js';
import { TypeSystemModule } from '../type-system/index.js';
import { FindWorkSummaries } from './application/find-work-summaries.use-case.js';
import { GetCatalogEntry } from './application/get-catalog-entry.use-case.js';
import { ImportCatalogEntry } from './application/import-catalog-entry.use-case.js';
import { ListStaleCatalogEntries } from './application/list-stale-catalog-entries.use-case.js';
import { RefreshCatalogEntry } from './application/refresh-catalog-entry.use-case.js';
import {
  CATALOG_ENTRY_REPOSITORY,
  type CatalogEntryRepository,
} from './application/ports/catalog-entry-repository.js';
import { DrizzleCatalogEntryRepository } from './infrastructure/persistence/drizzle-catalog-entry-repository.js';
import { FindPlatformExternalId } from './application/find-platform-external-id.use-case.js';
import { FindPlatform } from './application/find-platform.use-case.js';
import { ListPlatforms } from './application/list-platforms.use-case.js';
import {
  FindCatalogEntriesByIdentifier,
  FindCatalogEntryByExternalRef,
  SearchCatalogEntries,
} from './application/search-catalog-entries.use-case.js';
import { ResolveExternalPlatforms } from './application/resolve-external-platforms.use-case.js';
import { PLATFORM_CATALOG, type PlatformCatalog } from './application/ports/platform-catalog.js';
import { DrizzlePlatformCatalog } from './infrastructure/persistence/drizzle-platform-catalog.js';
import { CatalogEntriesController } from './interface/catalog-entries.controller.js';
import { PlatformsController } from './interface/platforms.controller.js';

@Module({
  imports: [TypeSystemModule],
  controllers: [PlatformsController, CatalogEntriesController],
  providers: [
    {
      provide: PLATFORM_CATALOG,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzlePlatformCatalog(db),
    },
    {
      provide: ListPlatforms,
      inject: [PLATFORM_CATALOG],
      useFactory: (catalog: PlatformCatalog) => new ListPlatforms(catalog),
    },
    {
      provide: FindPlatform,
      inject: [PLATFORM_CATALOG],
      useFactory: (catalog: PlatformCatalog) => new FindPlatform(catalog),
    },
    {
      provide: CATALOG_ENTRY_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleCatalogEntryRepository(db),
    },
    {
      provide: ImportCatalogEntry,
      inject: [CATALOG_ENTRY_REPOSITORY, ID_GENERATOR, CLOCK],
      useFactory: (entries: CatalogEntryRepository, ids: IdGenerator, clock: Clock) =>
        new ImportCatalogEntry(entries, ids, clock),
    },
    {
      provide: FindWorkSummaries,
      inject: [CATALOG_ENTRY_REPOSITORY],
      useFactory: (entries: CatalogEntryRepository) => new FindWorkSummaries(entries),
    },
    {
      provide: GetCatalogEntry,
      inject: [CATALOG_ENTRY_REPOSITORY],
      useFactory: (entries: CatalogEntryRepository) => new GetCatalogEntry(entries),
    },
    {
      provide: ListStaleCatalogEntries,
      inject: [CATALOG_ENTRY_REPOSITORY, CLOCK],
      useFactory: (entries: CatalogEntryRepository, clock: Clock) =>
        new ListStaleCatalogEntries(entries, clock),
    },
    {
      provide: RefreshCatalogEntry,
      inject: [CATALOG_ENTRY_REPOSITORY, CLOCK],
      useFactory: (entries: CatalogEntryRepository, clock: Clock) =>
        new RefreshCatalogEntry(entries, clock),
    },
    {
      provide: SearchCatalogEntries,
      inject: [CATALOG_ENTRY_REPOSITORY],
      useFactory: (entries: CatalogEntryRepository) => new SearchCatalogEntries(entries),
    },
    {
      provide: FindCatalogEntryByExternalRef,
      inject: [CATALOG_ENTRY_REPOSITORY],
      useFactory: (entries: CatalogEntryRepository) => new FindCatalogEntryByExternalRef(entries),
    },
    {
      provide: FindCatalogEntriesByIdentifier,
      inject: [CATALOG_ENTRY_REPOSITORY],
      useFactory: (entries: CatalogEntryRepository) => new FindCatalogEntriesByIdentifier(entries),
    },
    {
      provide: FindPlatformExternalId,
      inject: [PLATFORM_CATALOG],
      useFactory: (catalog: PlatformCatalog) => new FindPlatformExternalId(catalog),
    },
    {
      provide: ResolveExternalPlatforms,
      inject: [PLATFORM_CATALOG],
      useFactory: (catalog: PlatformCatalog) => new ResolveExternalPlatforms(catalog),
    },
  ],
  exports: [
    FindWorkSummaries,
    GetCatalogEntry,
    ListPlatforms,
    FindPlatform,
    FindPlatformExternalId,
    ResolveExternalPlatforms,
    ImportCatalogEntry,
    ListStaleCatalogEntries,
    RefreshCatalogEntry,
    SearchCatalogEntries,
    FindCatalogEntryByExternalRef,
    FindCatalogEntriesByIdentifier,
  ],
})
export class CatalogModule {}
