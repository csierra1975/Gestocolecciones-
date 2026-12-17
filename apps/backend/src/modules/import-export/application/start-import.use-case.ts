import { IMPORT_MAX_ROWS } from '@gestocolecciones/contracts';
import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import {
  ConflictError,
  ValidationError,
  type NotFoundError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { ImportJob } from '../domain/import-job.js';
import { newRow } from '../domain/import-row.js';
import { planColumns, readRow } from '../domain/row-reader.js';
import type { ImportFormat } from './ports/import-format.js';
import type { ImportJobRepository } from './ports/import-job-repository.js';
import type { ImportQueue } from './ports/import-queue.js';
import type { ImportTarget } from './ports/import-target.js';

export interface StartImportCommand {
  readonly userId: string;
  readonly collectionId: string;
  readonly fileName: string | null;
  readonly bytes: Uint8Array;
}

const fileIssue = (code: string) => new ValidationError([{ path: 'file', code }]);

/**
 * Primer paso de la importación: lee el fichero, convierte cada fila con el esquema de la
 * colección y deja el trabajo identificándose en segundo plano. Las filas con errores se
 * guardan igualmente (no se importarán) para que la persona las vea. Solo una importación
 * identificándose por persona a la vez, para no agotar el cupo compartido de los proveedores.
 */
export class StartImport {
  constructor(
    private readonly deps: {
      readonly target: ImportTarget;
      readonly format: ImportFormat;
      readonly jobs: ImportJobRepository;
      readonly queue: ImportQueue;
      readonly ids: IdGenerator;
      readonly clock: Clock;
    },
  ) {}

  async execute(
    command: StartImportCommand,
  ): Promise<Result<ImportJob, NotFoundError | ValidationError | ConflictError>> {
    const schema = await this.deps.target.schemaFor(command.collectionId, command.userId);
    if (!schema.ok) return schema;
    if (await this.deps.jobs.hasIdentifying(command.userId)) {
      return err(new ConflictError('import_in_progress'));
    }
    if (command.bytes.length === 0) return err(fileIssue('empty_file'));
    const table = this.deps.format.parse(command.bytes, IMPORT_MAX_ROWS + 1);
    if (!table.ok) return table;
    const { header, records } = table.value;
    if (records.length > IMPORT_MAX_ROWS) return err(fileIssue('too_many_rows'));
    const plan = planColumns(header, schema.value);
    const hasTitle = plan.targets.some(
      (t) => t?.kind === 'base' && (t.column === 'title' || t.column === 'barcode'),
    );
    if (!hasTitle) return err(fileIssue('missing_title_column'));
    const rows = records
      .map((record, index) => ({ record, line: index + 2 }))
      .filter(({ record }) => record.some((cell) => cell.trim().length > 0))
      .map(({ record, line }) => {
        const read = readRow(record, plan, schema.value);
        return newRow(line, read.values, read.issues);
      });
    if (rows.length === 0) return err(fileIssue('empty_file'));

    const job = ImportJob.start({
      id: this.deps.ids.next(),
      collectionId: command.collectionId,
      ownerId: command.userId,
      fileName: command.fileName,
      ignoredColumns: [...plan.ignored, ...plan.duplicated],
      rows,
      now: this.deps.clock.now(),
    });
    await this.deps.jobs.insert(job);
    await this.deps.queue.identify(job.id);
    return ok(job);
  }
}
