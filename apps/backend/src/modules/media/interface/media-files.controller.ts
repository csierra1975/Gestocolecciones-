import { Controller, Get, Inject, NotFoundException, Param, Query, Res } from '@nestjs/common';
import type { FastifyReply } from 'fastify';
import { Public } from '../../../shared-kernel/interface/http/auth-context.js';
import { PHOTO_STORAGE, type PhotoStorage } from '../application/ports/photo-storage.js';
import { LocalPhotoStorage } from '../infrastructure/storage/local-photo-storage.js';

/**
 * Lectura de fotos del almacenamiento local con URL firmada. Es pública porque la pide una
 * etiqueta `<img>` (sin token); la firma y la caducidad son el control de acceso. Con S3 no
 * se usa: las URLs firmadas apuntan al bucket.
 */
@Public()
@Controller('media')
export class MediaFilesController {
  constructor(@Inject(PHOTO_STORAGE) private readonly storage: PhotoStorage) {}

  @Get(':key')
  async read(
    @Param('key') key: string,
    @Query('expires') expires: string | undefined,
    @Query('signature') signature: string | undefined,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<Buffer> {
    const bytes =
      this.storage instanceof LocalPhotoStorage && expires && signature
        ? await this.storage.read(key, Number(expires), signature)
        : null;
    // Sin distinguir firma mala, caducada o fichero inexistente: no da pistas.
    if (!bytes) throw new NotFoundException();
    void reply
      .header('content-type', 'image/webp')
      .header('cache-control', 'private, max-age=300')
      .header('content-disposition', 'inline');
    return Buffer.from(bytes);
  }
}
