/** Fallo al descargar o leer una fuente; `code` es estable y se guarda como último error. */
export class FeedError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = 'FeedError';
  }
}
