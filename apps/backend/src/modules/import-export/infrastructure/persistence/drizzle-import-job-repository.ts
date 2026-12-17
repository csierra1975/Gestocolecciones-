import { and, asc, eq, sql } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { ImportJobRepository } from '../../application/ports/import-job-repository.js';
import { ImportJob, type ImportStatus } from '../../domain/import-job.js';
import type {
  ImportMatch,
  ImportOutcome,
  ImportRowState,
  UnmatchedReason,
} from '../../domain/import-row.js';
import {
  importJobs,
  importRows,
  type ImportJobRow,
  type ImportRowRecord,
} from './import-export.schema.js';

const INSERT_CHUNK = 500;

/** Importaciones en PostgreSQL: el trabajo en `import_jobs` y cada fila en `import_rows`. */
export class DrizzleImportJobRepository implements ImportJobRepository {
  constructor(private readonly db: Database) {}

  async insert(job: ImportJob): Promise<void> {
    const props = job.toProps();
    const rows = job.pullChangedRows().map((row) => toRecord(job.id, row));
    await this.db.transaction(async (tx) => {
      await tx.insert(importJobs).values(toJobRow(props));
      for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
        await tx.insert(importRows).values(rows.slice(i, i + INSERT_CHUNK));
      }
    });
  }

  async save(job: ImportJob): Promise<void> {
    const props = job.toProps();
    const rows = job.pullChangedRows().map((row) => toRecord(job.id, row));
    await this.db.transaction(async (tx) => {
      const { id, ...changes } = toJobRow(props);
      await tx.update(importJobs).set(changes).where(eq(importJobs.id, id));
      for (let i = 0; i < rows.length; i += INSERT_CHUNK) {
        await tx
          .insert(importRows)
          .values(rows.slice(i, i + INSERT_CHUNK))
          .onConflictDoUpdate({
            target: [importRows.importId, importRows.line],
            set: {
              values: sql`excluded.values`,
              match: sql`excluded.match`,
              unmatchedReason: sql`excluded.unmatched_reason`,
              candidates: sql`excluded.candidates`,
              selection: sql`excluded.selection`,
              issues: sql`excluded.issues`,
              outcome: sql`excluded.outcome`,
              itemId: sql`excluded.item_id`,
            },
          });
      }
    });
  }

  async findById(id: string): Promise<ImportJob | null> {
    const [row] = await this.db.select().from(importJobs).where(eq(importJobs.id, id));
    return row ? this.load(row) : null;
  }

  async hasIdentifying(ownerId: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: importJobs.id })
      .from(importJobs)
      .where(and(eq(importJobs.ownerId, ownerId), eq(importJobs.status, 'identifying')))
      .limit(1);
    return row !== undefined;
  }

  async findOwned(
    collectionId: string,
    importId: string,
    ownerId: string,
  ): Promise<ImportJob | null> {
    const [row] = await this.db
      .select()
      .from(importJobs)
      .where(
        and(
          eq(importJobs.id, importId),
          eq(importJobs.collectionId, collectionId),
          eq(importJobs.ownerId, ownerId),
        ),
      );
    return row ? this.load(row) : null;
  }

  private async load(row: ImportJobRow): Promise<ImportJob> {
    const records = await this.db
      .select()
      .from(importRows)
      .where(eq(importRows.importId, row.id))
      .orderBy(asc(importRows.line));
    return ImportJob.restore({
      id: row.id,
      collectionId: row.collectionId,
      ownerId: row.ownerId,
      status: row.status as ImportStatus,
      fileName: row.fileName,
      ignoredColumns: row.ignoredColumns,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      completedAt: row.completedAt,
      rows: records.map(toRowState),
    });
  }
}

function toJobRow(props: ReturnType<ImportJob['toProps']>): ImportJobRow {
  return {
    id: props.id,
    ownerId: props.ownerId,
    collectionId: props.collectionId,
    status: props.status,
    fileName: props.fileName,
    ignoredColumns: [...props.ignoredColumns],
    createdAt: props.createdAt,
    updatedAt: props.updatedAt,
    completedAt: props.completedAt,
  };
}

function toRecord(importId: string, row: ImportRowState): ImportRowRecord {
  return {
    importId,
    line: row.line,
    values: row.values,
    match: row.match,
    unmatchedReason: row.unmatchedReason,
    candidates: [...row.candidates],
    selection: row.selection,
    issues: [...row.issues],
    outcome: row.outcome,
    itemId: row.itemId,
  };
}

function toRowState(record: ImportRowRecord): ImportRowState {
  return {
    line: record.line,
    values: record.values,
    match: record.match as ImportMatch,
    unmatchedReason: record.unmatchedReason as UnmatchedReason | null,
    candidates: record.candidates,
    selection: record.selection,
    issues: record.issues,
    outcome: record.outcome as ImportOutcome | null,
    itemId: record.itemId,
  };
}
