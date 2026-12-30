import { PHOTO_MAX_SIDE } from '@gestocolecciones/contracts';
import sharp from 'sharp';
import type { ImageProcessor, ProcessedImage } from '../application/ports/image-processor.js';

/** Calidad WebP: prima que ocupe poco (ADR 093). */
const WEBP_QUALITY = 75;
/** Tope de píxeles al decodificar (protege de «bombas» de descompresión). */
const MAX_INPUT_PIXELS = 50_000_000;

/**
 * Reprocesa con Sharp: aplica la orientación EXIF, reduce si hace falta y vuelve a codificar
 * en WebP. Sharp no copia metadatos salvo que se le pida, así que EXIF, GPS, XMP e ICC se
 * quedan fuera; de una imagen animada solo se conserva el primer fotograma.
 */
export class SharpImageProcessor implements ImageProcessor {
  async process(bytes: Uint8Array): Promise<ProcessedImage | null> {
    try {
      const { data, info } = await sharp(bytes, {
        limitInputPixels: MAX_INPUT_PIXELS,
        failOn: 'error',
        animated: false,
      })
        .rotate()
        .resize({
          width: PHOTO_MAX_SIDE,
          height: PHOTO_MAX_SIDE,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .webp({ quality: WEBP_QUALITY })
        .toBuffer({ resolveWithObject: true });
      return {
        bytes: new Uint8Array(data),
        contentType: 'image/webp',
        width: info.width,
        height: info.height,
      };
    } catch {
      return null;
    }
  }
}
