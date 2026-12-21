import { Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { runJob } from '../../../../shared-kernel/infrastructure/telemetry/telemetry.js';
import type { RefreshSummary } from '../../application/refresh-catalog-entries.use-case.js';

export const CATALOG_REFRESH_QUEUE = 'metadata-catalog-refresh';
const SCHEDULER_ID = 'catalog-refresh';
const JOB_NAME = 'refresh-stale-entries';

export interface CatalogRefreshSchedulerOptions {
  readonly redisUrl: string;
  readonly intervalMs: number;
  /** Para aislar los tests de integración; por defecto, la cola de la app. */
  readonly queueName?: string;
}

/**
 * Adaptador de entrada del refresco en segundo plano con BullMQ sobre el Redis de la app
 * (sin servicios propios de ninguna nube, ADR 027). Registra un planificador repetible
 * (idempotente: varias réplicas comparten uno solo) y un worker que ejecuta la pasada.
 * BullMQ garantiza que cada ejecución la procesa una sola réplica.
 */
export class CatalogRefreshScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(CatalogRefreshScheduler.name);
  private queue: Queue | null = null;
  private worker: Worker | null = null;

  constructor(
    private readonly refresh: { execute(): Promise<RefreshSummary> },
    private readonly options: CatalogRefreshSchedulerOptions,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    // BullMQ necesita conexiones propias que esperen sin límite de reintentos por orden.
    const connection = { url: this.options.redisUrl, maxRetriesPerRequest: null };
    const name = this.options.queueName ?? CATALOG_REFRESH_QUEUE;
    this.queue = new Queue(name, { connection });
    this.worker = new Worker(name, () => this.run(), {
      connection,
      concurrency: 1,
    });
    this.worker.on('failed', (_job, error) => {
      this.logger.error(`Falló el refresco de fichas: ${error.message}`);
    });
    await this.queue.upsertJobScheduler(
      SCHEDULER_ID,
      { every: this.options.intervalMs },
      { name: JOB_NAME, opts: { removeOnComplete: 50, removeOnFail: 50 } },
    );
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }

  private async run(): Promise<RefreshSummary> {
    const summary = await runJob('catalog-refresh', () => this.refresh.execute());
    this.logger.log(
      `Refresco de fichas: ${summary.refreshed} actualizadas, ${summary.missing} sin datos, ` +
        `${summary.skipped} sin proveedor y ${summary.deferred} aplazadas (proveedor sin respuesta)`,
    );
    return summary;
  }
}
