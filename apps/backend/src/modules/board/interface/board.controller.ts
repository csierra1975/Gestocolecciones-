import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  createAdRequestSchema,
  listAdsQuerySchema,
  listMyAdsQuerySchema,
  type Ad as AdDto,
  type AdPage,
  type CreateAdRequest,
} from '@gestocolecciones/contracts';
import {
  CurrentUser,
  Public,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import {
  CloseAd,
  CreateAd,
  DeleteAd,
  GetAd,
  ListAds,
  ListMyAds,
  type AdView,
} from '../application/board-use-cases.js';
import { decodeCursor, encodeCursor } from './board-cursor.js';

const adIdPipe = new UuidParamPipe('ad_not_found');
const listPipe = new ZodValidationPipe(listAdsQuerySchema);
const minePipe = new ZodValidationPipe(listMyAdsQuerySchema);
const createPipe = new ZodValidationPipe(createAdRequestSchema);

const toDto = ({ ad, owner }: AdView, userId: string | undefined): AdDto => {
  const p = ad.toProps();
  return {
    id: p.id,
    type: p.type,
    status: p.status,
    title: p.title,
    description: p.description,
    catalogEntryId: p.catalogEntryId,
    price: p.price ? { amountMinor: p.price.amountMinor, currency: p.price.currency } : null,
    owner: { handle: owner.handle, displayName: owner.displayName },
    mine: p.ownerId === userId,
    createdAt: p.createdAt.toISOString(),
    expiresAt: p.expiresAt.toISOString(),
  };
};

/** El tablón público: cualquiera lo ve; quien tiene sesión sabe además cuáles son suyos. */
@Controller('board/ads')
export class BoardController {
  constructor(
    @Inject(ListAds) private readonly list: ListAds,
    @Inject(GetAd) private readonly getAd: GetAd,
  ) {}

  @Public()
  @Get()
  async ads(@Query(listPipe) query: ReturnType<typeof listAdsQuerySchema.parse>): Promise<AdPage> {
    const page = await this.list.execute({
      type: query.type,
      catalogEntryId: query.catalogEntryId,
      q: query.q,
      limit: query.limit,
      after: query.cursor ? decodeCursor(query.cursor) : undefined,
    });
    return {
      items: page.views.map((view) => toDto(view, undefined)),
      nextCursor: page.next ? encodeCursor(page.next) : null,
    };
  }

  @Public()
  @Get(':id')
  async ad(@Param('id', adIdPipe) id: string): Promise<AdDto> {
    return toDto(unwrapOrThrow(await this.getAd.execute({ adId: id })), undefined);
  }
}

/** Mis anuncios: publicar, ver, cerrar y borrar. */
@Controller('me/ads')
export class MyAdsController {
  constructor(
    @Inject(CreateAd) private readonly create: CreateAd,
    @Inject(ListMyAds) private readonly mine: ListMyAds,
    @Inject(CloseAd) private readonly close: CloseAd,
    @Inject(DeleteAd) private readonly remove: DeleteAd,
  ) {}

  @Get()
  async ads(
    @CurrentUser() user: AuthenticatedUser,
    @Query(minePipe) query: ReturnType<typeof listMyAdsQuerySchema.parse>,
  ): Promise<AdPage> {
    const page = await this.mine.execute({
      userId: user.userId,
      limit: query.limit,
      after: query.cursor ? decodeCursor(query.cursor) : undefined,
    });
    return {
      items: page.views.map((view) => toDto(view, user.userId)),
      nextCursor: page.next ? encodeCursor(page.next) : null,
    };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async publish(
    @CurrentUser() user: AuthenticatedUser,
    @Body(createPipe) body: CreateAdRequest,
  ): Promise<AdDto> {
    const view = unwrapOrThrow(await this.create.execute({ userId: user.userId, ...body }));
    return toDto(view, user.userId);
  }

  @Post(':id/close')
  @HttpCode(HttpStatus.OK)
  async closes(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', adIdPipe) id: string,
  ): Promise<AdDto> {
    const view = unwrapOrThrow(await this.close.execute({ userId: user.userId, adId: id }));
    return toDto(view, user.userId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', adIdPipe) id: string,
  ): Promise<void> {
    unwrapOrThrow(await this.remove.execute({ userId: user.userId, adId: id }));
  }
}
