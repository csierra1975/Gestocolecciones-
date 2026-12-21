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
import {
  CollectionsModule,
  CopyItemToCollection,
  DeleteItem,
  FindTradableItem,
  GetCollection,
  ReleaseTradedItem,
  RestoreTradedItem,
} from '../collections/index.js';
import { AreBlocked, CountConfirmedReports, ModerationModule } from '../moderation/index.js';
import { FindProfiles, GetPublicProfile, ProfilesModule } from '../profiles/index.js';
import {
  BLOCKS,
  CONDUCT_RECORD,
  DIRECTORY,
  INVENTORY,
  type Blocks,
  type ConductRecord,
  type Directory,
  type Inventory,
} from './application/ports/inventory.js';
import { TRADE_REPOSITORY, type TradeRepository } from './application/ports/trade-repository.js';
import {
  AcceptTrade,
  CancelTrade,
  ConfirmTrade,
  CountCompletedTrades,
  GetReputation,
  GetTrade,
  ListTrades,
  ProposeTrade,
  RejectTrade,
  ReviewTrade,
} from './application/trading-use-cases.js';
import { DrizzleTradeRepository } from './infrastructure/persistence/drizzle-trade-repository.js';
import {
  CollectionsInventory,
  ModerationBlocks,
  ModerationConductRecord,
  ProfilesDirectory,
} from './infrastructure/trading-adapters.js';
import { ReputationController, TradingController } from './interface/trading.controller.js';

/** Intercambios de ítems por ítems entre dos personas (ADR 044). */
@Module({
  imports: [CollectionsModule, ProfilesModule, ModerationModule],
  controllers: [TradingController, ReputationController],
  exports: [CountCompletedTrades],
  providers: [
    {
      provide: TRADE_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleTradeRepository(db),
    },
    {
      provide: INVENTORY,
      inject: [
        FindTradableItem,
        GetCollection,
        CopyItemToCollection,
        ReleaseTradedItem,
        DeleteItem,
        RestoreTradedItem,
      ],
      useFactory: (
        find: FindTradableItem,
        collection: GetCollection,
        copy: CopyItemToCollection,
        release: ReleaseTradedItem,
        remove: DeleteItem,
        restore: RestoreTradedItem,
      ) => new CollectionsInventory(find, collection, copy, release, remove, restore),
    },
    {
      provide: DIRECTORY,
      inject: [FindProfiles, GetPublicProfile],
      useFactory: (find: FindProfiles, get: GetPublicProfile) => new ProfilesDirectory(find, get),
    },
    {
      provide: BLOCKS,
      inject: [AreBlocked],
      useFactory: (query: AreBlocked) => new ModerationBlocks(query),
    },
    {
      provide: ProposeTrade,
      inject: [
        TRADE_REPOSITORY,
        DIRECTORY,
        INVENTORY,
        BLOCKS,
        RATE_LIMITER,
        ID_GENERATOR,
        CLOCK,
        DOMAIN_EVENT_PUBLISHER,
      ],
      useFactory: (
        trades: TradeRepository,
        directory: Directory,
        inventory: Inventory,
        blocks: Blocks,
        limiter: RateLimiter,
        ids: IdGenerator,
        clock: Clock,
        events: DomainEventPublisher,
      ) => new ProposeTrade(trades, directory, inventory, blocks, limiter, ids, clock, events),
    },
    {
      provide: AcceptTrade,
      inject: [TRADE_REPOSITORY, DIRECTORY, INVENTORY, BLOCKS, CLOCK, DOMAIN_EVENT_PUBLISHER],
      useFactory: (
        trades: TradeRepository,
        directory: Directory,
        inventory: Inventory,
        blocks: Blocks,
        clock: Clock,
        events: DomainEventPublisher,
      ) => new AcceptTrade(trades, directory, inventory, blocks, clock, events),
    },
    {
      provide: RejectTrade,
      inject: [TRADE_REPOSITORY, DIRECTORY, CLOCK, DOMAIN_EVENT_PUBLISHER],
      useFactory: (
        trades: TradeRepository,
        directory: Directory,
        clock: Clock,
        events: DomainEventPublisher,
      ) => new RejectTrade(trades, directory, clock, events),
    },
    {
      provide: CancelTrade,
      inject: [TRADE_REPOSITORY, DIRECTORY, CLOCK, DOMAIN_EVENT_PUBLISHER],
      useFactory: (
        trades: TradeRepository,
        directory: Directory,
        clock: Clock,
        events: DomainEventPublisher,
      ) => new CancelTrade(trades, directory, clock, events),
    },
    {
      provide: ConfirmTrade,
      inject: [TRADE_REPOSITORY, DIRECTORY, INVENTORY, CLOCK, DOMAIN_EVENT_PUBLISHER],
      useFactory: (
        trades: TradeRepository,
        directory: Directory,
        inventory: Inventory,
        clock: Clock,
        events: DomainEventPublisher,
      ) => new ConfirmTrade(trades, directory, inventory, clock, events),
    },
    {
      provide: ReviewTrade,
      inject: [TRADE_REPOSITORY, DIRECTORY, CLOCK],
      useFactory: (trades: TradeRepository, directory: Directory, clock: Clock) =>
        new ReviewTrade(trades, directory, clock),
    },
    {
      provide: CountCompletedTrades,
      inject: [TRADE_REPOSITORY],
      useFactory: (trades: TradeRepository) => new CountCompletedTrades(trades),
    },
    {
      provide: CONDUCT_RECORD,
      inject: [CountConfirmedReports],
      useFactory: (query: CountConfirmedReports) => new ModerationConductRecord(query),
    },
    {
      provide: GetReputation,
      inject: [TRADE_REPOSITORY, DIRECTORY, CONDUCT_RECORD, CLOCK],
      useFactory: (
        trades: TradeRepository,
        directory: Directory,
        conduct: ConductRecord,
        clock: Clock,
      ) => new GetReputation(trades, directory, conduct, clock),
    },
    {
      provide: GetTrade,
      inject: [TRADE_REPOSITORY, DIRECTORY],
      useFactory: (trades: TradeRepository, directory: Directory) =>
        new GetTrade(trades, directory),
    },
    {
      provide: ListTrades,
      inject: [TRADE_REPOSITORY, DIRECTORY],
      useFactory: (trades: TradeRepository, directory: Directory) =>
        new ListTrades(trades, directory),
    },
  ],
})
export class TradingModule {}
