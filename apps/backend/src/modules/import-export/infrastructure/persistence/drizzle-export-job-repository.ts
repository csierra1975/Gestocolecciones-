import { and, eq, lte } from 'drizzle-orm';
import type { Database } from '../../../../infrastructure/database/database.types.js';
import type { ExportJobRepository } from '../../application/ports/export-job-repository.js';
import { ExportJob, type ExportFormatName, type ExportStatus } from '../../domain/export-job.js';
import { exportFiles, exportJobs, type ExportJobRow } from './import-export.schema.js';

/** Exportaciones en PostgreSQL: el trabajo en `export_jobs` y el fichero en `export_files`. */
export class DrizzleExportJobRepository implements ExportJobRepository {
  constructor(private readonly db: Database) {}

  async save(job: ExportJob): Promise<void> {
    const { id, ...changes } = job.toProps();
    await this.db
      .insert(exportJobs)
      .values({ id, ...changes })
      .onConflictDoUpdate({ target: exportJobs.id, set: changes });
  }

  async findById(id: string): Promise<ExportJob | null> {
    const [row] = await this.db.select().from(exportJobs).where(eq(exportJobs.id, id));
    return row ? toJob(row) : null;
  }

  async findOwned(
    collectionId: string,
    exportId: string,
    ownerId: string,
  ): Promise<ExportJob | null> {
    const [row] = await this.db
      .select()
      .from(exportJobs)
      .where(
        and(
          eq(exportJobs.id, exportId),
          eq(exportJobs.collectionId, collectionId),
          eq(exportJobs.ownerId, ownerId),
        ),
      );
    return row ? toJob(row) : null;
  }

  async saveFile(exportId: string, content: Uint8Array): Promise<void> {
    await this.db
      .insert(exportFiles)
      .values({ exportId, content })
      .onConflictDoUpdate({ target: exportFiles.exportId, set: { content } });
  }

  async readFile(exportId: string): Promise<Uint8Array | null> {
    const [row] = await this.db
      .select({ content: exportFiles.content })
      .from(exportFiles)
      .where(eq(exportFiles.exportId, exportId));
    return row?.content ?? null;
  }

  async deleteExpired(now: Date): Promise<number> {
    const deleted = await this.db
      .delete(exportJobs)
      .where(lte(exportJobs.expiresAt, now))
      .returning({ id: exportJobs.id });
    return deleted.length;
  }
}

function toJob(row: ExportJobRow): ExportJob {
  return ExportJob.restore({
    ...row,
    format: row.format as ExportFormatName,
    status: row.status as ExportStatus,
  });
}
