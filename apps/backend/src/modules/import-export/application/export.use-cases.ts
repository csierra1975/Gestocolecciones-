import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import type { ConflictError, NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import {
  ExportJob,
  exportNotFound,
  exportNotReady,
  type ExportFormatName,
} from '../domain/export-job.js';
import type { ExportItem } from '../domain/row-writer.js';
import { normalizeText } from '../domain/text-normalization.js';
import type { ExportFileFormats } from './ports/export-file-format.js';
import type { ExportJobRepository } from './ports/export-job-repository.js';
import type { ExportQueue } from './ports/export-queue.js';
import type { ExportSource } from './ports/export-source.js';

interface ExportQuery {
  readonly userId: string;
  readonly collectionId: string;
  readonly exportId: string;
}

/** Pide una exportación: comprueba que la colección es de la persona y la encola. */
export class StartExport {
  constructor(
    private readonly deps: {
      readonly source: ExportSource;
      readonly jobs: ExportJobRepository;
      readonly queue: ExportQueue;
      readonly ids: IdGenerator;
      readonly clock: Clock;
    },
  ) {}

  async execute(command: {
    userId: string;
    collectionId: string;
    format: ExportFormatName;
  }): Promise<Result<ExportJob, NotFoundError>> {
    const collection = await this.deps.source.collection(command.collectionId, command.userId);
    if (!collection.ok) return collection;
    const job = ExportJob.start({
      id: this.deps.ids.next(),
      collectionId: command.collectionId,
      ownerId: command.userId,
      format: command.format,
      now: this.deps.clock.now(),
    });
    await this.deps.jobs.save(job);
    await this.deps.queue.export(job.id);
    return ok(job);
  }
}

/**
 * Trabajo en segundo plano: lee la colección entera, escribe el fichero en el formato pedido y
 * lo guarda para descargarlo. De paso borra las exportaciones caducadas.
 */
export class RunExport {
  constructor(
    private readonly deps: {
      readonly source: ExportSource;
      readonly jobs: ExportJobRepository;
      readonly formats: ExportFileFormats;
      readonly clock: Clock;
    },
  ) {}

  async execute(exportId: string): Promise<void> {
    await this.deps.jobs.deleteExpired(this.deps.clock.now());
    const job = await this.deps.jobs.findById(exportId);
    if (!job || job.status !== 'preparing') return;
    const format = this.deps.formats.get(job.format);
    const collection = await this.deps.source.collection(job.collectionId, job.ownerId);
    if (!format || !collection.ok) {
      job.fail(this.deps.clock.now());
      await this.deps.jobs.save(job);
      return;
    }
    const items: ExportItem[] = [];
    for await (const item of this.deps.source.items(job.collectionId, job.ownerId)) {
      items.push(item);
    }
    const now = this.deps.clock.now();
    const content = format.write({ collection: collection.value, items, exportedAt: now });
    await this.deps.jobs.saveFile(job.id, content);
    job.complete({
      fileName: fileNameOf(collection.value.name, now, format.extension),
      itemCount: items.length,
      now,
    });
    await this.deps.jobs.save(job);
  }
}

/** «Mis Juegos Retro» el 1 de marzo de 2026 → «mis-juegos-retro-2026-03-01.csv». */
export function fileNameOf(collectionName: string, date: Date, extension: string): string {
  const slug = normalizeText(collectionName)
    .split(' ')
    .filter((word) => /^[a-z0-9]+$/.test(word))
    .join('-')
    .slice(0, 60);
  return `${slug || 'coleccion'}-${date.toISOString().slice(0, 10)}.${extension}`;
}

export class GetExport {
  constructor(private readonly jobs: ExportJobRepository) {}

  async execute(query: ExportQuery): Promise<Result<ExportJob, NotFoundError>> {
    const job = await this.jobs.findOwned(query.collectionId, query.exportId, query.userId);
    return job ? ok(job) : err(exportNotFound());
  }
}

export interface ExportFile {
  readonly fileName: string;
  readonly contentType: string;
  readonly content: Uint8Array;
}

/** Fichero de una exportación lista; una caducada ya no existe. */
export class DownloadExport {
  constructor(
    private readonly jobs: ExportJobRepository,
    private readonly formats: ExportFileFormats,
    private readonly clock: Clock,
  ) {}

  async execute(query: ExportQuery): Promise<Result<ExportFile, NotFoundError | ConflictError>> {
    const job = await this.jobs.findOwned(query.collectionId, query.exportId, query.userId);
    const now = this.clock.now();
    if (!job || job.isExpired(now)) return err(exportNotFound());
    if (!job.isDownloadable(now) || !job.fileName) return err(exportNotReady());
    const content = await this.jobs.readFile(job.id);
    const format = this.formats.get(job.format);
    if (!content || !format) return err(exportNotFound());
    return ok({ fileName: job.fileName, contentType: format.contentType, content });
  }
}
