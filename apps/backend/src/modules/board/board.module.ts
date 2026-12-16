import { Module } from '@nestjs/common';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../shared-kernel/application/ports/domain-event-publisher.js';
import {
  ID_GENERATOR,
  type IdGenerator,
} from '../../shared-kernel/application/ports/id-generator.js';
import {
  RATE_LIMITER,
  type RateLimiter,
} from '../../shared-kernel/application/ports/rate-limiter.js';
import { CatalogModule, GetCatalogEntry } from '../catalog/index.js';
import { FindProfiles, ProfilesModule } from '../profiles/index.js';
import {
  CloseAd,
  CreateAd,
  DeleteAd,
  ListClosedSalePrices,
  GetAd,
  ListAds,
  ListMyAds,
} from './application/board-use-cases.js';
import { AD_REPOSITORY, type AdRepository } from './application/ports/ad-repository.js';
import { CATALOG, DIRECTORY, type Catalog, type Directory } from './application/ports/directory.js';
import { CatalogEntries, ProfilesDirectory } from './infrastructure/board-adapters.js';
import { DrizzleAdRepository } from './infrastructure/persistence/drizzle-ad-repository.js';
import { BoardController, MyAdsController } from './interface/board.controller.js';

/** Tablón de anuncios de venta, compra y cambio (ADR 046). */
@Module({
  imports: [ProfilesModule, CatalogModule],
  controllers: [BoardController, MyAdsController],
  providers: [
    {
      provide: AD_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleAdRepository(db),
    },
    {
      provide: DIRECTORY,
      inject: [FindProfiles],
      useFactory: (find: FindProfiles) => new ProfilesDirectory(find),
    },
    {
      provide: CATALOG,
      inject: [GetCatalogEntry],
      useFactory: (get: GetCatalogEntry) => new CatalogEntries(get),
    },
    {
      provide: CreateAd,
      inject: [
        AD_REPOSITORY,
        DIRECTORY,
        CATALOG,
        RATE_LIMITER,
        ID_GENERATOR,
        CLOCK,
        DOMAIN_EVENT_PUBLISHER,
      ],
      useFactory: (
        ads: AdRepository,
        directory: Directory,
        catalog: Catalog,
        limiter: RateLimiter,
        ids: IdGenerator,
        clock: Clock,
        events: DomainEventPublisher,
      ) => new CreateAd(ads, directory, catalog, limiter, ids, clock, events),
    },
    {
      provide: ListAds,
      inject: [AD_REPOSITORY, DIRECTORY, CLOCK],
      useFactory: (ads: AdRepository, directory: Directory, clock: Clock) =>
        new ListAds(ads, directory, clock),
    },
    {
      provide: GetAd,
      inject: [AD_REPOSITORY, DIRECTORY, CLOCK],
      useFactory: (ads: AdRepository, directory: Directory, clock: Clock) =>
        new GetAd(ads, directory, clock),
    },
    {
      provide: ListMyAds,
      inject: [AD_REPOSITORY, DIRECTORY],
      useFactory: (ads: AdRepository, directory: Directory) => new ListMyAds(ads, directory),
    },
    {
      provide: CloseAd,
      inject: [AD_REPOSITORY, DIRECTORY, CLOCK],
      useFactory: (ads: AdRepository, directory: Directory, clock: Clock) =>
        new CloseAd(ads, directory, clock),
    },
    {
      provide: DeleteAd,
      inject: [AD_REPOSITORY],
      useFactory: (ads: AdRepository) => new DeleteAd(ads),
    },
    {
      provide: ListClosedSalePrices,
      inject: [AD_REPOSITORY],
      useFactory: (ads: AdRepository) => new ListClosedSalePrices(ads),
    },
  ],
  exports: [ListClosedSalePrices],
})
export class BoardModule {}
