import { Inject, Module, type OnModuleInit } from '@nestjs/common';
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
import type { InProcessEventBus } from '../../shared-kernel/infrastructure/in-process-event-bus.js';
import { EVENT_BUS } from '../../shared-kernel/shared-kernel.module.js';
import { CatalogModule, GetCatalogEntry } from '../catalog/index.js';
import { CATALOG, type Catalog } from './application/ports/catalog.js';
import { WISH_REPOSITORY, type WishRepository } from './application/ports/wish-repository.js';
import {
  AddWish,
  ListWishes,
  MatchPublishedAd,
  RemoveWish,
} from './application/wishlist-use-cases.js';
import { DrizzleWishRepository } from './infrastructure/persistence/drizzle-wish-repository.js';
import { CatalogEntries } from './infrastructure/wishlist-adapters.js';
import { WishlistController } from './interface/wishlist.controller.js';

/** Lista de deseos privada, con avisos cuando el tablón tiene algo que encaja (ADR 049). */
@Module({
  imports: [CatalogModule],
  controllers: [WishlistController],
  providers: [
    {
      provide: WISH_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleWishRepository(db),
    },
    {
      provide: CATALOG,
      inject: [GetCatalogEntry],
      useFactory: (get: GetCatalogEntry) => new CatalogEntries(get),
    },
    {
      provide: AddWish,
      inject: [WISH_REPOSITORY, CATALOG, ID_GENERATOR, CLOCK],
      useFactory: (wishes: WishRepository, catalog: Catalog, ids: IdGenerator, clock: Clock) =>
        new AddWish(wishes, catalog, ids, clock),
    },
    {
      provide: ListWishes,
      inject: [WISH_REPOSITORY],
      useFactory: (wishes: WishRepository) => new ListWishes(wishes),
    },
    {
      provide: RemoveWish,
      inject: [WISH_REPOSITORY],
      useFactory: (wishes: WishRepository) => new RemoveWish(wishes),
    },
    {
      provide: MatchPublishedAd,
      inject: [WISH_REPOSITORY, DOMAIN_EVENT_PUBLISHER, CLOCK],
      useFactory: (wishes: WishRepository, events: DomainEventPublisher, clock: Clock) =>
        new MatchPublishedAd(wishes, events, clock),
    },
  ],
})
export class WishlistModule implements OnModuleInit {
  constructor(
    @Inject(EVENT_BUS) private readonly bus: InProcessEventBus,
    @Inject(MatchPublishedAd) private readonly match: MatchPublishedAd,
  ) {}

  /** Escucha los anuncios publicados y avisa a quien los buscaba. */
  onModuleInit(): void {
    this.bus.subscribe('AdPublished', async (event) => {
      await this.match.execute(event);
    });
  }
}
