/** Cola de trabajos en segundo plano de las exportaciones. */
export interface ExportQueue {
  export(exportId: string): Promise<void>;
}

export const EXPORT_QUEUE = Symbol('ExportQueue');
