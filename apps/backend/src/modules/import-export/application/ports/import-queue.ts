/** Cola de trabajos en segundo plano de las importaciones (identificar y crear los ítems). */
export interface ImportQueue {
  identify(importId: string): Promise<void>;
  run(importId: string): Promise<void>;
}

export const IMPORT_QUEUE = Symbol('ImportQueue');
