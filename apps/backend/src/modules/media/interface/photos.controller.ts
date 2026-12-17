import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  tagPhotoRequestSchema,
  type Photo as PhotoDto,
  type PhotoList,
  type TagPhotoRequest,
} from '@gestocolecciones/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { DeletePhoto } from '../application/delete-photo.use-case.js';
import { ListPhotos } from '../application/list-photos.use-case.js';
import { UploadPhoto } from '../application/upload-photo.use-case.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { TagPhoto } from '../application/tag-photo.use-case.js';
import { toPhotoDto } from './photo.mapper.js';
import { RateLimit } from '../../../shared-kernel/interface/http/rate-limit.js';

const collectionIdPipe = new UuidParamPipe('collection_not_found');
const itemIdPipe = new UuidParamPipe('item_not_found');

/**
 * Fotos de un ítem propio. La subida manda el fichero tal cual en el cuerpo
 * (`Content-Type: image/jpeg`, `image/png`, `image/webp` o `application/octet-stream`).
 */
@Controller('collections/:collectionId/items/:itemId/photos')
export class PhotosController {
  constructor(
    @Inject(UploadPhoto) private readonly uploadPhoto: UploadPhoto,
    @Inject(ListPhotos) private readonly listPhotos: ListPhotos,
    @Inject(DeletePhoto) private readonly deletePhoto: DeletePhoto,
    @Inject(TagPhoto) private readonly tagPhoto: TagPhoto,
  ) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Param('itemId', itemIdPipe) itemId: string,
  ): Promise<PhotoList> {
    const views = unwrapOrThrow(
      await this.listPhotos.execute({ userId: user.userId, collectionId, itemId }),
    );
    return { items: views.map(toPhotoDto) };
  }

  @Post()
  @RateLimit({ name: 'photo-upload', by: 'user', limit: 100, windowSeconds: 3600 })
  async upload(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Param('itemId', itemIdPipe) itemId: string,
    @Body() body: unknown,
  ): Promise<PhotoDto> {
    const view = unwrapOrThrow(
      await this.uploadPhoto.execute({
        userId: user.userId,
        collectionId,
        itemId,
        // Con otro Content-Type (JSON, formulario...) el cuerpo no llega como bytes: se trata
        // como un fichero vacío, que no tiene firma de imagen.
        bytes: Buffer.isBuffer(body) ? new Uint8Array(body) : new Uint8Array(),
      }),
    );
    return toPhotoDto(view);
  }

  @Patch(':photoId')
  async tag(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Param('itemId', itemIdPipe) itemId: string,
    @Param('photoId', new UuidParamPipe('photo_not_found')) photoId: string,
    @Body(new ZodValidationPipe(tagPhotoRequestSchema)) body: TagPhotoRequest,
  ): Promise<PhotoDto> {
    return toPhotoDto(
      unwrapOrThrow(
        await this.tagPhoto.execute({
          userId: user.userId,
          collectionId,
          itemId,
          photoId,
          component: body.component,
          defects: body.defects,
        }),
      ),
    );
  }

  @Delete(':photoId')
  @HttpCode(204)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Param('itemId', itemIdPipe) itemId: string,
    @Param('photoId', new UuidParamPipe('photo_not_found')) photoId: string,
  ): Promise<void> {
    unwrapOrThrow(
      await this.deletePhoto.execute({ userId: user.userId, collectionId, itemId, photoId }),
    );
  }
}
