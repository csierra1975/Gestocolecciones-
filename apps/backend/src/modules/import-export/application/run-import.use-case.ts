import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { ImportJob } from '../domain/import-job.js';
import type { ImportRowState, RowIssue } from '../domain/import-row.js';
import type { BarcodeIndex } from './ports/barcode-index.js';
import type { ImportJobRepository } from './ports/import-job-repository.js';
import type { ImportTarget } from './ports/import-target.js';

const SAVE_EVERY = 10;

/**
 * Segundo plano: crea los ítems de las filas confirmadas con los casos de uso de collections.
 * Cada fila guarda su resultado, así que si el trabajo se repite no duplica ítems. Una fila
 * que falla no detiene las demás.
 */
export class RunImport {
  constructor(
    private readonly jobs: ImportJobRepository,
    private readonly target: ImportTarget,
    private readonly barcodes: BarcodeIndex,
    private readonly clock: Clock,
  ) {}

  async execute(importId: string): Promise<void> {
    const job = await this.jobs.findById(importId);
    if (job?.status !== 'importing') return;
    let sinceSave = 0;
    for (const row of job.rowsToImport()) {
      await this.importRow(job, row);
      if (++sinceSave >= SAVE_EVERY) {
        await this.jobs.save(job);
        sinceSave = 0;
      }
    }
    job.complete(this.clock.now());
    await this.jobs.save(job);
  }

  private async importRow(job: ImportJob, row: ImportRowState): Promise<void> {
    const selection = row.selection;
    if (!selection || selection.kind === 'skip') {
      job.recordSkipped(row.line, this.clock.now());
      return;
    }
    const candidate =
      selection.kind === 'candidate'
        ? row.candidates.find(
            (c) => c.provider === selection.provider && c.externalId === selection.externalId,
          )
        : undefined;
    // Sin plataforma en la fila, vale la del candidato si solo tiene una.
    const platformId =
      row.values.platformId ??
      (candidate?.platformIds.length === 1 ? (candidate.platformIds[0] ?? null) : null);
    const values = {
      ...row.values,
      title: row.values.title ?? candidate?.title ?? null,
      platformId,
      attributes: platformId
        ? { ...row.values.attributes, platform: platformId }
        : row.values.attributes,
    };
    const added = await this.target.addItem({
      userId: job.ownerId,
      collectionId: job.collectionId,
      values,
      ...(candidate
        ? { metadata: { provider: candidate.provider, externalId: candidate.externalId } }
        : {}),
    });
    const now = this.clock.now();
    if (!added.ok) {
      job.recordFailed(row.line, issuesOf(added.error), now);
      return;
    }
    job.recordImported(row.line, added.value, now);
    if (candidate && values.barcode && values.title) {
      await this.barcodes.remember(
        {
          barcode: values.barcode,
          provider: candidate.provider,
          externalId: candidate.externalId,
          title: candidate.title,
          platformId,
        },
        now,
      );
    }
  }
}

function issuesOf(error: { kind: string; code: string; issues?: readonly RowIssue[] }): RowIssue[] {
  if (error.kind === 'validation' && error.issues && error.issues.length > 0) {
    return error.issues.map(({ path, code }) => ({ path, code }));
  }
  return [{ path: 'item', code: error.code }];
}
