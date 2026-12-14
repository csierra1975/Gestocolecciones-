import { Module } from '@nestjs/common';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { FindPlatformExternalId } from './application/find-platform-external-id.use-case.js';
import { FindPlatform } from './application/find-platform.use-case.js';
import { ListPlatforms } from './application/list-platforms.use-case.js';
import { ResolveExternalPlatforms } from './application/resolve-external-platforms.use-case.js';
import { PLATFORM_CATALOG, type PlatformCatalog } from './application/ports/platform-catalog.js';
import { DrizzlePlatformCatalog } from './infrastructure/persistence/drizzle-platform-catalog.js';
import { PlatformsController } from './interface/platforms.controller.js';

@Module({
  controllers: [PlatformsController],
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
  exports: [FindPlatform, FindPlatformExternalId, ResolveExternalPlatforms],
})
export class CatalogModule {}
