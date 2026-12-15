import type { ImportJob } from '../../domain/import-job.js';

/** Persistencia de las importaciones y sus filas. */
export interface ImportJobRepository {
  insert(job: ImportJob): Promise<void>;
  /** Guarda el estado del trabajo y las filas que han cambiado. */
  save(job: ImportJob): Promise<void>;
  findById(id: string): Promise<ImportJob | null>;
  /** La importación, si es de esa persona y de esa colección. */
  findOwned(collectionId: string, importId: string, ownerId: string): Promise<ImportJob | null>;
}

export const IMPORT_JOB_REPOSITORY = Symbol('ImportJobRepository');
