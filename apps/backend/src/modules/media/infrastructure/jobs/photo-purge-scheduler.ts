import { Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { runJob } from '../../../../shared-kernel/infrastructure/telemetry/telemetry.js';
import type { PurgeSummary } from '../../application/purge-orphan-photos.use-case.js';

export const PHOTO_PURGE_QUEUE = 'media-photo-purge';
const SCHEDULER_ID = 'photo-purge';
const JOB_NAME = 'purge-orphan-photos';

export interface PhotoPurgeSchedulerOptions {
  readonly redisUrl: string;
  readonly intervalMs: number;
  /** Para aislar los tests de integración; por defecto, la cola de la app. */
  readonly queueName?: string;
}

/**
 * Purga periódica de fotos de ítems borrados, con BullMQ sobre el Redis de la app (ADR 029):
 * un planificador repetible e idempotente y un worker; cada pasada la ejecuta una réplica.
 */
export class PhotoPurgeScheduler implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(PhotoPurgeScheduler.name);
  private queue: Queue | null = null;
  private worker: Worker | null = null;

  constructor(
    private readonly purge: { execute(): Promise<PurgeSummary> },
    private readonly options: PhotoPurgeSchedulerOptions,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    const connection = { url: this.options.redisUrl, maxRetriesPerRequest: null };
    const name = this.options.queueName ?? PHOTO_PURGE_QUEUE;
    this.queue = new Queue(name, { connection });
    this.worker = new Worker(name, () => this.run(), { connection, concurrency: 1 });
    this.worker.on('failed', (_job, error) => {
      this.logger.error(`Falló la purga de fotos: ${error.message}`);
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

  private async run(): Promise<PurgeSummary> {
    const summary = await runJob('photo-purge', () => this.purge.execute());
    if (summary.purged > 0 || summary.failed > 0) {
      this.logger.log(
        `Purga de fotos: ${String(summary.purged)} borradas y ${String(summary.failed)} pendientes`,
      );
    }
    return summary;
  }
}
