/** Código de barras ya identificado por alguna persona al importar. */
export interface BarcodeMapping {
  readonly barcode: string;
  readonly provider: string;
  readonly externalId: string;
  readonly title: string;
  readonly platformId: string | null;
}

/**
 * Índice propio de códigos de barras: se llena al confirmar filas con código y ficha, y con el
 * tiempo resuelve la mayoría sin llamadas externas (IGDB y RAWG no buscan por código).
 */
export interface BarcodeIndex {
  find(barcode: string): Promise<BarcodeMapping | null>;
  /**
   * Guarda la correspondencia solo si el código aún no tiene una: la primera identificación se
   * conserva, para que nadie pueda reescribir la de otra persona (ADR 054). Devuelve la que
   * queda guardada.
   */
  remember(mapping: BarcodeMapping, now: Date): Promise<BarcodeMapping>;
}

export const BARCODE_INDEX = Symbol('BarcodeIndex');
