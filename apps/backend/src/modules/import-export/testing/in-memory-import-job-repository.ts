import type { ImportJobRepository } from '../application/ports/import-job-repository.js';
import { ImportJob, type ImportJobProps } from '../domain/import-job.js';

/** Repositorio en memoria con la misma semántica que el de PostgreSQL. */
export class InMemoryImportJobRepository implements ImportJobRepository {
  private readonly jobs = new Map<string, ImportJobProps>();
  /** Veces que se ha guardado, para comprobar que el progreso se guarda por tandas. */
  saves = 0;

  insert(job: ImportJob): Promise<void> {
    if (this.jobs.has(job.id)) return Promise.reject(new Error(`Duplicada: ${job.id}`));
    job.pullChangedRows();
    this.jobs.set(job.id, structuredClone(job.toProps()));
    return Promise.resolve();
  }

  save(job: ImportJob): Promise<void> {
    if (!this.jobs.has(job.id)) return Promise.reject(new Error(`No existe: ${job.id}`));
    job.pullChangedRows();
    this.jobs.set(job.id, structuredClone(job.toProps()));
    this.saves++;
    return Promise.resolve();
  }

  findById(id: string): Promise<ImportJob | null> {
    const props = this.jobs.get(id);
    return Promise.resolve(props ? ImportJob.restore(structuredClone(props)) : null);
  }

  hasIdentifying(ownerId: string): Promise<boolean> {
    return Promise.resolve(
      [...this.jobs.values()].some(
        (job) => job.ownerId === ownerId && job.status === 'identifying',
      ),
    );
  }

  findOwned(collectionId: string, importId: string, ownerId: string): Promise<ImportJob | null> {
    const props = this.jobs.get(importId);
    const owned = props?.collectionId === collectionId && props.ownerId === ownerId;
    return Promise.resolve(owned ? ImportJob.restore(structuredClone(props)) : null);
  }
}
