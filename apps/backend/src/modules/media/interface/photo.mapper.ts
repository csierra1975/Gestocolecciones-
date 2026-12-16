import type { Photo as PhotoDto } from '@gestocolecciones/contracts';
import type { PhotoView } from '../application/photo-view.js';

export function toPhotoDto({ photo, url, urlExpiresAt }: PhotoView): PhotoDto {
  const p = photo.toProps();
  return {
    id: p.id,
    // Las fotos que se devuelven siempre tienen ítem (las huérfanas no se listan).
    itemId: p.itemId ?? '',
    url,
    urlExpiresAt: urlExpiresAt.toISOString(),
    contentType: p.contentType,
    width: p.width,
    height: p.height,
    sizeBytes: p.sizeBytes,
    createdAt: p.createdAt.toISOString(),
    component: p.component,
    defects: [...p.defects],
  };
}
