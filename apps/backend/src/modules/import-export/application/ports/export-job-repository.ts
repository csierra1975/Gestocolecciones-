import type { ExportJob } from '../../domain/export-job.js';

/** Persistencia de las exportaciones y de sus ficheros. */
export interface ExportJobRepository {
  save(job: ExportJob): Promise<void>;
  findById(id: string): Promise<ExportJob | null>;
  /** La exportación, si es de esa persona y de esa colección. */
  findOwned(collectionId: string, exportId: string, ownerId: string): Promise<ExportJob | null>;
  saveFile(exportId: string, content: Uint8Array): Promise<void>;
  readFile(exportId: string): Promise<Uint8Array | null>;
  /** Borra las exportaciones caducadas (y sus ficheros); devuelve cuántas. */
  deleteExpired(now: Date): Promise<number>;
}

export const EXPORT_JOB_REPOSITORY = Symbol('ExportJobRepository');
