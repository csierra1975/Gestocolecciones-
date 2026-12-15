import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { importNotFound, type ImportJob } from '../domain/import-job.js';
import type { ImportRowState, ImportSelection } from '../domain/import-row.js';
import type { ImportJobRepository } from './ports/import-job-repository.js';
import type { ImportQueue } from './ports/import-queue.js';
import type { ImportTarget } from './ports/import-target.js';

export interface ImportRef {
  readonly userId: string;
  readonly collectionId: string;
  readonly importId: string;
}

async function findOwned(
  jobs: ImportJobRepository,
  ref: ImportRef,
): Promise<Result<ImportJob, NotFoundError>> {
  const job = await jobs.findOwned(ref.collectionId, ref.importId, ref.userId);
  return job ? ok(job) : err(importNotFound());
}

/** Una importación propia, con sus filas (la pantalla la consulta mientras avanza). */
export class GetImport {
  constructor(private readonly jobs: ImportJobRepository) {}

  execute(ref: ImportRef): Promise<Result<ImportJob, NotFoundError>> {
    return findOwned(this.jobs, ref);
  }
}

/** Decide qué hacer con una fila durante la revisión: un candidato, alta manual u omitirla. */
export class SelectImportRow {
  constructor(
    private readonly jobs: ImportJobRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: ImportRef & { readonly line: number; readonly selection: ImportSelection },
  ): Promise<Result<ImportRowState, NotFoundError | ConflictError | ValidationError>> {
    const job = await findOwned(this.jobs, command);
    if (!job.ok) return job;
    const selected = job.value.select(command.line, command.selection, this.clock.now());
    if (!selected.ok) return selected;
    await this.jobs.save(job.value);
    const row = job.value.rows.find((r) => r.line === command.line);
    return row ? ok(row) : err(importNotFound());
  }
}

/**
 * Confirma la revisión y encola la creación de los ítems. Es idempotente: confirmar otra vez
 * (p. ej. un reintento de red) no vuelve a crear nada.
 */
export class ConfirmImport {
  constructor(
    private readonly jobs: ImportJobRepository,
    private readonly queue: ImportQueue,
    private readonly clock: Clock,
  ) {}

  async execute(
    command: ImportRef & { readonly unresolved: 'manual' | 'skip' },
  ): Promise<Result<ImportJob, NotFoundError | ConflictError>> {
    const job = await findOwned(this.jobs, command);
    if (!job.ok) return job;
    const confirmed = job.value.confirm(command.unresolved, this.clock.now());
    if (!confirmed.ok) return confirmed;
    if (confirmed.value) {
      await this.jobs.save(job.value);
      await this.queue.run(job.value.id);
    }
    return ok(job.value);
  }
}

/** Deshace una importación terminada (durante 24 horas): borra los ítems que creó. */
export class UndoImport {
  constructor(
    private readonly jobs: ImportJobRepository,
    private readonly target: ImportTarget,
    private readonly clock: Clock,
  ) {}

  async execute(ref: ImportRef): Promise<Result<ImportJob, NotFoundError | ConflictError>> {
    const job = await findOwned(this.jobs, ref);
    if (!job.ok) return job;
    const undone = job.value.undo(this.clock.now());
    if (!undone.ok) return undone;
    for (const itemId of undone.value) {
      await this.target.removeItem({ userId: ref.userId, collectionId: ref.collectionId, itemId });
    }
    await this.jobs.save(job.value);
    return ok(job.value);
  }
}
