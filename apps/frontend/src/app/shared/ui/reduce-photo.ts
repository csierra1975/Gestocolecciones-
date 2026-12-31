import {
  COVER_PHOTO_MAX_BYTES,
  COVER_PHOTO_MAX_SIDE,
  PHOTO_ACCEPTED_TYPES,
} from '@gestocolecciones/contracts';

const ACCEPTED: readonly string[] = PHOTO_ACCEPTED_TYPES;
const JPEG_QUALITY = 0.85;

/** Hasta dónde se reduce una foto. */
export interface PhotoLimits {
  readonly maxSide: number;
  readonly maxBytes: number;
}

/** Límites de la foto con la que se identifica un juego (ADR 065). */
const COVER_LIMITS: PhotoLimits = {
  maxSide: COVER_PHOTO_MAX_SIDE,
  maxBytes: COVER_PHOTO_MAX_BYTES,
};

/**
 * Reduce una foto en el dispositivo antes de enviarla: lado mayor limitado (1600 px si no se
 * indica otra cosa), JPEG y orientación de la cámara aplicada (ADR 065). Una foto de móvil de varios MB queda en unos
 * cientos de KB, que se suben rápido. Si el navegador no sabe reducirla, se envía tal cual
 * cuando ya cumple los límites; si no, devuelve null.
 */
export async function reducePhoto(
  file: Blob,
  { maxSide, maxBytes }: PhotoLimits = COVER_LIMITS,
): Promise<Blob | null> {
  const reduced = await reduceWithCanvas(file, maxSide).catch(() => null);
  if (reduced && reduced.size <= maxBytes) return reduced;
  return ACCEPTED.includes(file.type) && file.size <= maxBytes ? file : null;
}

async function reduceWithCanvas(file: Blob, maxSide: number): Promise<Blob | null> {
  if (typeof createImageBitmap !== 'function') return null;
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return null;
    // JPEG no tiene transparencia: sin fondo, lo transparente de un PNG saldría negro.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    return await new Promise<Blob | null>((resolve) => {
      canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY);
    });
  } finally {
    bitmap.close();
  }
}
