import { Inject, Logger, Module, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/env.schema.js';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { runJob } from '../../shared-kernel/infrastructure/telemetry/telemetry.js';
import { ConvertAmounts, RefreshExchangeRates } from './application/exchange-rate-use-cases.js';
import {
  EXCHANGE_RATE_REPOSITORY,
  EXCHANGE_RATE_SOURCE,
  type ExchangeRateRepository,
  type ExchangeRateSource,
} from './application/ports/exchange-rate-ports.js';
import { EcbExchangeRateSource } from './infrastructure/ecb-exchange-rate-source.js';
import { DrizzleExchangeRateRepository } from './infrastructure/persistence/drizzle-exchange-rate-repository.js';

const logger = new Logger('ExchangeRates');
const HOUR_MS = 60 * 60_000;
/** La primera descarga, poco después de arrancar: no compite con el arranque. */
const FIRST_PASS_DELAY_MS = 30_000;
const ECB_TIMEOUT_MS = 10_000;

/**
 * Tipos de cambio de referencia (ADR 075): se descargan del BCE en segundo plano, se guarda
 * el histórico por día y se convierten importes con los últimos guardados.
 */
@Module({
  providers: [
    {
      provide: EXCHANGE_RATE_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleExchangeRateRepository(db),
    },
    {
      provide: EXCHANGE_RATE_SOURCE,
      useFactory: () => new EcbExchangeRateSource({ timeoutMs: ECB_TIMEOUT_MS }),
    },
    {
      provide: RefreshExchangeRates,
      inject: [EXCHANGE_RATE_SOURCE, EXCHANGE_RATE_REPOSITORY],
      useFactory: (source: ExchangeRateSource, repository: ExchangeRateRepository) =>
        new RefreshExchangeRates(source, repository),
    },
    {
      provide: ConvertAmounts,
      inject: [EXCHANGE_RATE_REPOSITORY],
      useFactory: (repository: ExchangeRateRepository) => new ConvertAmounts(repository),
    },
  ],
  exports: [ConvertAmounts, RefreshExchangeRates],
})
export class ExchangeRatesModule implements OnModuleInit, OnModuleDestroy {
  private timer: NodeJS.Timeout | null = null;
  private firstPass: NodeJS.Timeout | null = null;
  private running = false;

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    @Inject(RefreshExchangeRates) private readonly refresh: RefreshExchangeRates,
  ) {}

  /** Descarga periódica (si está activada): una a la vez, y un fallo nunca tumba el servidor. */
  onModuleInit(): void {
    if (!this.config.EXCHANGE_RATES_ENABLED) return;
    this.firstPass = setTimeout(() => void this.pass(), FIRST_PASS_DELAY_MS);
    this.firstPass.unref();
    this.timer = setInterval(
      () => void this.pass(),
      this.config.EXCHANGE_RATES_INTERVAL_HOURS * HOUR_MS,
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
      const result = await runJob('exchange-rates', () => this.refresh.execute());
      if (result.ok) {
        logger.log(
          `Tipos de cambio del ${result.value.date}: ${String(result.value.currencies)} monedas`,
        );
      } else {
        logger.warn({ issues: result.error.issues }, 'Tipos de cambio descartados por inválidos');
      }
    } catch (error) {
      logger.error({ err: error }, 'Fallo al descargar los tipos de cambio');
    } finally {
      this.running = false;
    }
  }
}
