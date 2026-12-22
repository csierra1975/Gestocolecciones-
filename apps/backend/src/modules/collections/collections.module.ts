import { Module } from '@nestjs/common';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import {
  ID_GENERATOR,
  type IdGenerator,
} from '../../shared-kernel/application/ports/id-generator.js';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../shared-kernel/application/ports/domain-event-publisher.js';
import {
  CatalogModule,
  FindPlatform,
  FindWorkSummaries,
  ImportCatalogEntry,
  ListPlatforms,
} from '../catalog/index.js';
import { GetWorkSnapshot, MetadataModule } from '../metadata/index.js';
import { ConvertAmounts, ExchangeRatesModule } from '../exchange-rates/index.js';
import {
  CURRENCY_CONVERTER,
  type CurrencyConverter,
} from './application/ports/currency-converter.js';
import { ExchangeRatesCurrencyConverter } from './infrastructure/exchange-rates-currency-converter.js';
import { CATALOG_LINKER, type CatalogLinker } from './application/ports/catalog-linker.js';
import { MetadataCatalogLinker } from './infrastructure/metadata-catalog-linker.js';
import {
  GetCollectionType,
  TypeSystemModule,
  ValidateFieldValues,
  ValidateItemAttributes,
} from '../type-system/index.js';
import { AddItem } from './application/add-item.use-case.js';
import { DeleteItem } from './application/delete-item.use-case.js';
import {
  HandOverReservedItems,
  ReleaseReservedItems,
  ReserveItems,
} from './application/agreement-items.use-cases.js';
import { GetItem } from './application/get-item.use-case.js';
import { GetCollectionStats } from './application/get-collection-stats.use-case.js';
import {
  COLLECTION_STATS_READER,
  type CollectionStatsReader,
} from './application/ports/collection-stats-reader.js';
import { DrizzleCollectionStatsReader } from './infrastructure/persistence/drizzle-collection-stats-reader.js';
import { BrowseItems } from './application/browse-items.use-case.js';
import { ListItems } from './application/list-items.use-case.js';
import { FindPublicContent } from './application/public-content.use-case.js';
import {
  GetSharedCollection,
  GetSharedItem,
  ListPublicCollections,
  ListSharedItems,
} from './application/shared-collections.use-cases.js';
import { ITEM_READER, type ItemReader } from './application/ports/item-reader.js';
import { ItemContextResolver } from './application/item-context-resolver.js';
import { ITEM_REPOSITORY, type ItemRepository } from './application/ports/item-repository.js';
import { UpdateCustomFields } from './application/update-custom-fields.use-case.js';
import {
  CopyItemToCollection,
  FindTradableItem,
  ReleaseTradedItem,
  RestoreTradedItem,
} from './application/trade-items.use-cases.js';
import { UpdateItem } from './application/update-item.use-case.js';
import { randomKeyGenerator } from './infrastructure/random-key-generator.js';
import { DrizzleItemRepository } from './infrastructure/persistence/drizzle-item-repository.js';
import { ItemsController } from './interface/items.controller.js';
import { CreateCollection } from './application/create-collection.use-case.js';
import { DeleteCollection } from './application/delete-collection.use-case.js';
import { GetCollection } from './application/get-collection.use-case.js';
import { CountCataloguedItems } from './application/count-catalogued-items.use-case.js';
import { ListPurchaseSamples } from './application/list-purchase-samples.use-case.js';
import { ListCollections } from './application/list-collections.use-case.js';
import {
  COLLECTION_REPOSITORY,
  type CollectionRepository,
} from './application/ports/collection-repository.js';
import { RenewShareLink } from './application/renew-share-link.use-case.js';
import { UpdateCollection } from './application/update-collection.use-case.js';
import { DrizzleCollectionRepository } from './infrastructure/persistence/drizzle-collection-repository.js';
import { CollectionsController } from './interface/collections.controller.js';

@Module({
  imports: [TypeSystemModule, CatalogModule, MetadataModule, ExchangeRatesModule],
  controllers: [CollectionsController, ItemsController],
  providers: [
    {
      provide: COLLECTION_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleCollectionRepository(db),
    },
    {
      provide: CreateCollection,
      inject: [GetCollectionType, COLLECTION_REPOSITORY, ID_GENERATOR, CLOCK],
      useFactory: (
        types: GetCollectionType,
        repo: CollectionRepository,
        ids: IdGenerator,
        clock: Clock,
      ) => new CreateCollection(types, repo, ids, clock),
    },
    {
      provide: ListCollections,
      inject: [COLLECTION_REPOSITORY],
      useFactory: (repo: CollectionRepository) => new ListCollections(repo),
    },
    {
      provide: GetCollection,
      inject: [COLLECTION_REPOSITORY],
      useFactory: (repo: CollectionRepository) => new GetCollection(repo),
    },
    {
      provide: UpdateCollection,
      inject: [COLLECTION_REPOSITORY, CLOCK, DOMAIN_EVENT_PUBLISHER],
      useFactory: (repo: CollectionRepository, clock: Clock, events: DomainEventPublisher) =>
        new UpdateCollection(repo, clock, events),
    },
    {
      provide: RenewShareLink,
      inject: [COLLECTION_REPOSITORY, ID_GENERATOR, CLOCK],
      useFactory: (repo: CollectionRepository, ids: IdGenerator, clock: Clock) =>
        new RenewShareLink(repo, ids, clock),
    },
    {
      provide: UpdateCustomFields,
      inject: [COLLECTION_REPOSITORY, CLOCK],
      useFactory: (repo: CollectionRepository, clock: Clock) =>
        new UpdateCustomFields(repo, randomKeyGenerator, clock),
    },
    {
      provide: COLLECTION_STATS_READER,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleCollectionStatsReader(db),
    },
    {
      provide: CURRENCY_CONVERTER,
      inject: [ConvertAmounts],
      useFactory: (convert: ConvertAmounts) => new ExchangeRatesCurrencyConverter(convert),
    },
    {
      provide: GetCollectionStats,
      inject: [COLLECTION_REPOSITORY, COLLECTION_STATS_READER, CURRENCY_CONVERTER, CLOCK],
      useFactory: (
        repo: CollectionRepository,
        reader: CollectionStatsReader,
        converter: CurrencyConverter,
        clock: Clock,
      ) => new GetCollectionStats(repo, reader, converter, clock),
    },
    {
      provide: DeleteCollection,
      inject: [COLLECTION_REPOSITORY, ITEM_REPOSITORY],
      useFactory: (repo: CollectionRepository, items: ItemRepository) =>
        new DeleteCollection(repo, items),
    },
    {
      provide: ITEM_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleItemRepository(db),
    },
    // El mismo adaptador sirve el lado de lectura (CQRS ligero).
    { provide: ITEM_READER, useExisting: ITEM_REPOSITORY },
    {
      provide: ListItems,
      inject: [COLLECTION_REPOSITORY, GetCollectionType, ITEM_READER],
      useFactory: (
        collections: CollectionRepository,
        types: GetCollectionType,
        reader: ItemReader,
      ) => new ListItems(collections, types, reader),
    },
    {
      provide: BrowseItems,
      inject: [
        COLLECTION_REPOSITORY,
        GetCollectionType,
        ITEM_READER,
        ListPlatforms,
        FindWorkSummaries,
        CURRENCY_CONVERTER,
      ],
      useFactory: (
        collections: CollectionRepository,
        types: GetCollectionType,
        reader: ItemReader,
        platforms: ListPlatforms,
        works: FindWorkSummaries,
        converter: CurrencyConverter,
      ) => new BrowseItems(collections, types, reader, platforms, works, converter),
    },
    {
      provide: ItemContextResolver,
      inject: [ValidateItemAttributes, ValidateFieldValues, FindPlatform],
      useFactory: (
        validate: ValidateItemAttributes,
        validateCustom: ValidateFieldValues,
        platforms: FindPlatform,
      ) => new ItemContextResolver(validate, validateCustom, platforms),
    },
    {
      provide: CATALOG_LINKER,
      inject: [GetWorkSnapshot, ImportCatalogEntry],
      useFactory: (snapshots: GetWorkSnapshot, importEntry: ImportCatalogEntry) =>
        new MetadataCatalogLinker(snapshots, importEntry),
    },
    {
      provide: AddItem,
      inject: [
        COLLECTION_REPOSITORY,
        ITEM_REPOSITORY,
        ItemContextResolver,
        ID_GENERATOR,
        CLOCK,
        DOMAIN_EVENT_PUBLISHER,
        CATALOG_LINKER,
      ],
      useFactory: (
        collections: CollectionRepository,
        items: ItemRepository,
        contexts: ItemContextResolver,
        ids: IdGenerator,
        clock: Clock,
        events: DomainEventPublisher,
        catalog: CatalogLinker,
      ) => new AddItem(collections, items, contexts, ids, clock, events, catalog),
    },
    {
      provide: FindTradableItem,
      inject: [COLLECTION_REPOSITORY, ITEM_REPOSITORY],
      useFactory: (collections: CollectionRepository, items: ItemRepository) =>
        new FindTradableItem(collections, items),
    },
    {
      provide: CopyItemToCollection,
      inject: [
        COLLECTION_REPOSITORY,
        ITEM_REPOSITORY,
        ItemContextResolver,
        ID_GENERATOR,
        CLOCK,
        DOMAIN_EVENT_PUBLISHER,
      ],
      useFactory: (
        collections: CollectionRepository,
        items: ItemRepository,
        contexts: ItemContextResolver,
        ids: IdGenerator,
        clock: Clock,
        events: DomainEventPublisher,
      ) => new CopyItemToCollection(collections, items, contexts, ids, clock, events),
    },
    {
      provide: ReleaseTradedItem,
      inject: [ITEM_REPOSITORY, CLOCK],
      useFactory: (items: ItemRepository, clock: Clock) => new ReleaseTradedItem(items, clock),
    },
    {
      provide: ReserveItems,
      inject: [ITEM_REPOSITORY, CLOCK],
      useFactory: (items: ItemRepository, clock: Clock) => new ReserveItems(items, clock),
    },
    {
      provide: ReleaseReservedItems,
      inject: [ITEM_REPOSITORY, CLOCK],
      useFactory: (items: ItemRepository, clock: Clock) => new ReleaseReservedItems(items, clock),
    },
    {
      provide: HandOverReservedItems,
      inject: [ITEM_REPOSITORY, CLOCK],
      useFactory: (items: ItemRepository, clock: Clock) => new HandOverReservedItems(items, clock),
    },
    {
      provide: RestoreTradedItem,
      inject: [ITEM_REPOSITORY, CLOCK],
      useFactory: (items: ItemRepository, clock: Clock) => new RestoreTradedItem(items, clock),
    },
    {
      provide: GetItem,
      inject: [ITEM_REPOSITORY],
      useFactory: (items: ItemRepository) => new GetItem(items),
    },
    {
      provide: UpdateItem,
      inject: [COLLECTION_REPOSITORY, ITEM_REPOSITORY, ItemContextResolver, CLOCK],
      useFactory: (
        collections: CollectionRepository,
        items: ItemRepository,
        contexts: ItemContextResolver,
        clock: Clock,
      ) => new UpdateItem(collections, items, contexts, clock),
    },
    {
      provide: DeleteItem,
      inject: [ITEM_REPOSITORY],
      useFactory: (items: ItemRepository) => new DeleteItem(items),
    },
    {
      provide: CountCataloguedItems,
      inject: [ITEM_READER],
      useFactory: (items: ItemReader) => new CountCataloguedItems(items),
    },
    {
      provide: ListPurchaseSamples,
      inject: [ITEM_READER],
      useFactory: (items: ItemReader) => new ListPurchaseSamples(items),
    },
    {
      provide: FindPublicContent,
      inject: [COLLECTION_REPOSITORY, ITEM_READER],
      useFactory: (collections: CollectionRepository, items: ItemReader) =>
        new FindPublicContent(collections, items),
    },
    {
      provide: GetSharedCollection,
      inject: [COLLECTION_REPOSITORY, ITEM_READER],
      useFactory: (collections: CollectionRepository, items: ItemReader) =>
        new GetSharedCollection(collections, items),
    },
    {
      provide: ListPublicCollections,
      inject: [COLLECTION_REPOSITORY, ITEM_READER],
      useFactory: (collections: CollectionRepository, items: ItemReader) =>
        new ListPublicCollections(collections, items),
    },
    {
      provide: ListSharedItems,
      inject: [COLLECTION_REPOSITORY, ITEM_READER, GetCollectionType],
      useFactory: (
        collections: CollectionRepository,
        items: ItemReader,
        types: GetCollectionType,
      ) => new ListSharedItems(collections, items, types),
    },
    {
      provide: GetSharedItem,
      inject: [COLLECTION_REPOSITORY, ITEM_READER, GetCollectionType],
      useFactory: (
        collections: CollectionRepository,
        items: ItemReader,
        types: GetCollectionType,
      ) => new GetSharedItem(collections, items, types),
    },
  ],
  exports: [
    FindTradableItem,
    ReserveItems,
    ReleaseReservedItems,
    HandOverReservedItems,
    CopyItemToCollection,
    ReleaseTradedItem,
    RestoreTradedItem,
    GetItem,
    GetCollection,
    AddItem,
    DeleteItem,
    ListItems,
    BrowseItems,
    GetSharedCollection,
    ListPublicCollections,
    ListSharedItems,
    GetSharedItem,
    FindPublicContent,
    CountCataloguedItems,
    ListPurchaseSamples,
  ],
})
export class CollectionsModule {}
