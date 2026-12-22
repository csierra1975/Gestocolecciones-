import { Inject, Logger, Module, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/env.schema.js';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import { runJob } from '../../shared-kernel/infrastructure/telemetry/telemetry.js';
import { BoardModule, ListClosedSalePrices } from '../board/index.js';
import {
  CollectionsModule,
  GetCollection,
  GetItem,
  ListItems,
  ListPurchaseSamples,
} from '../collections/index.js';
import { GetCollectionType, TypeSystemModule } from '../type-system/index.js';
import {
  MARKET_PRICE_PROVIDERS,
  MARKET_SNAPSHOT_REPOSITORY,
  VALUATION_ITEMS,
  type MarketPriceProvider,
  type MarketSnapshotRepository,
  type ValuationItems,
} from './application/ports/valuation-ports.js';
import {
  GetCollectionValueHistory,
  GetItemMarketValue,
  TakeMarketSnapshots,
} from './application/valuation-use-cases.js';
import { DrizzleMarketSnapshotRepository } from './infrastructure/persistence/drizzle-market-snapshot-repository.js';
import {
  BoardPriceProvider,
  CollectionsValuationItems,
  CommunityPriceProvider,
} from './infrastructure/valuation-adapters.js';
import { ValuationController } from './interface/valuation.controller.js';

const logger = new Logger('Valuation');
const HOUR_MS = 60 * 60_000;
/** La primera pasada, un poco después de arrancar: no compite con el arranque. */
const FIRST_PASS_DELAY_MS = 60_000;

/**
 * Valor de mercado estimado con histórico (ADR 062): fuentes de precios combinables,
 * instantáneas semanales y la evolución de cada colección frente a lo pagado.
 */
@Module({
  imports: [CollectionsModule, BoardModule, TypeSystemModule],
  controllers: [ValuationController],
  providers: [
    {
      provide: MARKET_SNAPSHOT_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleMarketSnapshotRepository(db),
    },
    {
      // Un proveedor externo se añade aquí solo con licencia para mostrar sus precios.
      provide: MARKET_PRICE_PROVIDERS,
      inject: [ListPurchaseSamples, ListClosedSalePrices],
      useFactory: (purchases: ListPurchaseSamples, sales: ListClosedSalePrices) => [
        new CommunityPriceProvider(purchases),
        new BoardPriceProvider(sales),
      ],
    },
    {
      provide: VALUATION_ITEMS,
      inject: [GetCollection, ListItems, GetItem, GetCollectionType],
      useFactory: (
        getCollection: GetCollection,
        listItems: ListItems,
        getItem: GetItem,
        getType: GetCollectionType,
      ) => new CollectionsValuationItems(getCollection, listItems, getItem, getType),
    },
    {
      provide: TakeMarketSnapshots,
      inject: [MARKET_PRICE_PROVIDERS, MARKET_SNAPSHOT_REPOSITORY, CLOCK],
      useFactory: (
        providers: readonly MarketPriceProvider[],
        snapshots: MarketSnapshotRepository,
        clock: Clock,
      ) => new TakeMarketSnapshots(providers, snapshots, clock),
    },
    {
      provide: GetItemMarketValue,
      inject: [VALUATION_ITEMS, MARKET_SNAPSHOT_REPOSITORY, CLOCK],
      useFactory: (items: ValuationItems, snapshots: MarketSnapshotRepository, clock: Clock) =>
        new GetItemMarketValue(items, snapshots, clock),
    },
    {
      provide: GetCollectionValueHistory,
      inject: [VALUATION_ITEMS, MARKET_SNAPSHOT_REPOSITORY, CLOCK],
      useFactory: (items: ValuationItems, snapshots: MarketSnapshotRepository, clock: Clock) =>
        new GetCollectionValueHistory(items, snapshots, clock),
    },
  ],
  exports: [TakeMarketSnapshots],
})
export class ValuationModule implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private firstPass: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(TakeMarketSnapshots) private readonly snapshots: TakeMarketSnapshots,
  ) {}

  /** Pasada periódica (si está activada): una a la vez, y un fallo nunca tumba el servidor. */
  onModuleInit(): void {
    if (!this.config.MARKET_SNAPSHOTS_ENABLED) return;
    this.firstPass = setTimeout(() => void this.pass(), FIRST_PASS_DELAY_MS);
    this.firstPass.unref();
    this.timer = setInterval(
      () => void this.pass(),
      this.config.MARKET_SNAPSHOTS_INTERVAL_HOURS * HOUR_MS,
    );
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.firstPass) clearTimeout(this.firstPass);
    if (this.timer) clearInterval(this.timer);
    this.firstPass = null;
    this.timer = null;
  }

  private async pass(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const saved = await runJob('market-snapshots', () => this.snapshots.execute());
      logger.log(`Instantánea del valor de mercado: ${String(saved)} estimaciones`);
    } catch (error) {
      logger.error({ err: error }, 'Fallo al tomar la instantánea del valor de mercado');
    } finally {
      this.running = false;
    }
  }
}
