import type { ExportJobRepository } from '../application/ports/export-job-repository.js';
import { ExportJob, type ExportJobProps } from '../domain/export-job.js';

/** Repositorio en memoria con la misma semántica que el de PostgreSQL. */
export class InMemoryExportJobRepository implements ExportJobRepository {
  private readonly jobs = new Map<string, ExportJobProps>();
  private readonly files = new Map<string, Uint8Array>();

  save(job: ExportJob): Promise<void> {
    this.jobs.set(job.id, structuredClone(job.toProps()));
    return Promise.resolve();
  }

  findById(id: string): Promise<ExportJob | null> {
    const props = this.jobs.get(id);
    return Promise.resolve(props ? ExportJob.restore(structuredClone(props)) : null);
  }

  findOwned(collectionId: string, exportId: string, ownerId: string): Promise<ExportJob | null> {
    const props = this.jobs.get(exportId);
    const owned = props?.collectionId === collectionId && props.ownerId === ownerId;
    return Promise.resolve(owned ? ExportJob.restore(structuredClone(props)) : null);
  }

  saveFile(exportId: string, content: Uint8Array): Promise<void> {
    this.files.set(exportId, new Uint8Array(content));
    return Promise.resolve();
  }

  readFile(exportId: string): Promise<Uint8Array | null> {
    const content = this.files.get(exportId);
    return Promise.resolve(content ? new Uint8Array(content) : null);
  }

  deleteExpired(now: Date): Promise<number> {
    let deleted = 0;
    for (const [id, props] of this.jobs) {
      if (props.expiresAt && props.expiresAt.getTime() <= now.getTime()) {
        this.jobs.delete(id);
        this.files.delete(id);
        deleted++;
      }
    }
    return Promise.resolve(deleted);
  }
}
