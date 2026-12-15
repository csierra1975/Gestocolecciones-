import type { ImageProcessor, ProcessedImage } from '../application/ports/image-processor.js';

/** Procesador de mentira: devuelve unos bytes fijos o null si `broken`. */
export class FakeImageProcessor implements ImageProcessor {
  broken = false;
  readonly received: Uint8Array[] = [];

  process(bytes: Uint8Array): Promise<ProcessedImage | null> {
    this.received.push(bytes);
    return Promise.resolve(
      this.broken
        ? null
        : { bytes: Uint8Array.from([1, 2, 3]), contentType: 'image/webp', width: 640, height: 480 },
    );
  }
}
