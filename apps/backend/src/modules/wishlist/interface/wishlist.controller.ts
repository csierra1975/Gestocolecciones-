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
} from '@nestjs/common';
import {
  addWishRequestSchema,
  type AddWishRequest,
  type Wish as WishDto,
  type WishList,
} from '@gestocolecciones/contracts';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { AddWish, ListWishes, RemoveWish } from '../application/wishlist-use-cases.js';
import type { Wish } from '../domain/wish.js';

const toDto = (wish: Wish): WishDto => {
  const p = wish.toProps();
  return {
    id: p.id,
    title: p.title,
    catalogEntryId: p.catalogEntryId,
    note: p.note,
    maxPrice: p.maxPrice
      ? { amountMinor: p.maxPrice.amountMinor, currency: p.maxPrice.currency }
      : null,
    createdAt: p.createdAt.toISOString(),
  };
};

/** Mi lista de deseos: siempre es privada. */
@Controller('me/wishlist')
export class WishlistController {
  constructor(
    @Inject(AddWish) private readonly add: AddWish,
    @Inject(ListWishes) private readonly list: ListWishes,
    @Inject(RemoveWish) private readonly remove: RemoveWish,
  ) {}

  @Get()
  async wishes(@CurrentUser() user: AuthenticatedUser): Promise<WishList> {
    return { items: (await this.list.execute({ userId: user.userId })).map(toDto) };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(addWishRequestSchema)) body: AddWishRequest,
  ): Promise<WishDto> {
    return toDto(unwrapOrThrow(await this.add.execute({ userId: user.userId, ...body })));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidParamPipe('wish_not_found')) id: string,
  ): Promise<void> {
    unwrapOrThrow(await this.remove.execute({ userId: user.userId, wishId: id }));
  }
}
