export interface ProcessedImage {
  readonly bytes: Uint8Array;
  readonly contentType: string;
  readonly width: number;
  readonly height: number;
}

/**
 * Reprocesa una imagen ya aceptada por su firma: la decodifica y la vuelve a codificar, lo que
 * descarta los metadatos (EXIF, ubicación GPS, perfiles) y cualquier contenido incrustado.
 * Devuelve null si la imagen no se puede decodificar.
 */
export interface ImageProcessor {
  process(bytes: Uint8Array): Promise<ProcessedImage | null>;
}

export const IMAGE_PROCESSOR = Symbol('ImageProcessor');
