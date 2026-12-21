import { Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { Queue, Worker, type Job } from 'bullmq';
import { runJob } from '../../../../shared-kernel/infrastructure/telemetry/telemetry.js';
import type { ExportQueue } from '../../application/ports/export-queue.js';
import type { ImportQueue } from '../../application/ports/import-queue.js';

export const IMPORT_QUEUE_NAME = 'import-export-imports';

type ImportJobName = 'identify' | 'run' | 'export';

export interface ImportHandlers {
  identify(importId: string): Promise<void>;
  run(importId: string): Promise<void>;
  export(exportId: string): Promise<void>;
}

export interface BullMqImportQueueOptions {
  readonly redisUrl: string;
  /** Para aislar los tests de integración; por defecto, la cola de la app. */
  readonly queueName?: string;
  /** Espera antes del primer reintento (crece exponencialmente); 5 s por defecto. */
  readonly retryDelayMs?: number;
}

/**
 * Cola de importaciones y exportaciones con BullMQ sobre el Redis de la app (ADR 032). Cada paso de una
 * importación es un trabajo con id propio, así que encolarlo dos veces no lo duplica; si una
 * réplica cae a mitad, BullMQ lo reintenta y el caso de uso sigue por donde iba.
 */
export class BullMqImportQueue
  implements ImportQueue, ExportQueue, OnApplicationBootstrap, OnApplicationShutdown
{
  private readonly logger = new Logger(BullMqImportQueue.name);
  private queue: Queue | null = null;
  private worker: Worker | null = null;

  constructor(
    private readonly handlers: ImportHandlers,
    private readonly options: BullMqImportQueueOptions,
  ) {}

  onApplicationBootstrap(): void {
    const connection = { url: this.options.redisUrl, maxRetriesPerRequest: null };
    const name = this.options.queueName ?? IMPORT_QUEUE_NAME;
    this.queue = new Queue(name, { connection });
    this.worker = new Worker(name, (job: Job<{ id: string }>) => this.process(job), {
      connection,
      concurrency: 2,
    });
    this.worker.on('failed', (job, error) => {
      this.logger.error(
        `Falló el paso ${job?.name ?? '?'} de una importación o exportación: ${error.message}`,
      );
    });
  }

  async onApplicationShutdown(): Promise<void> {
    await this.worker?.close();
    await this.queue?.close();
  }

  identify(importId: string): Promise<void> {
    return this.add('identify', importId);
  }

  run(importId: string): Promise<void> {
    return this.add('run', importId);
  }

  export(exportId: string): Promise<void> {
    return this.add('export', exportId);
  }

  private async add(name: ImportJobName, id: string): Promise<void> {
    if (!this.queue) throw new Error('La cola de importaciones no ha arrancado');
    await this.queue.add(
      name,
      { id },
      {
        jobId: `${name}-${id}`,
        attempts: 5,
        backoff: { type: 'exponential', delay: this.options.retryDelayMs ?? 5000 },
        removeOnComplete: 100,
        removeOnFail: 100,
      },
    );
  }

  private process(job: Job<{ id: string }>): Promise<void> {
    const name = job.name as ImportJobName;
    return runJob(`import-export-${name}`, () => this.handlers[name](job.data.id));
  }
}
