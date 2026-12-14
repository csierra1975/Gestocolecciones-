import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Inject,
  Param,
  Patch,
  Post,
  Res,
} from '@nestjs/common';
import {
  createItemRequestSchema,
  updateItemRequestSchema,
  type CreateItemRequest,
  type Item as ItemDto,
  type UpdateItemRequest,
} from '@gestocolecciones/contracts';
import type { FastifyReply } from 'fastify';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { expectedVersionFrom, versionEtag } from '../../../shared-kernel/interface/http/etag.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { AddItem } from '../application/add-item.use-case.js';
import { DeleteItem } from '../application/delete-item.use-case.js';
import { GetItem } from '../application/get-item.use-case.js';
import { UpdateItem } from '../application/update-item.use-case.js';
import type { Item } from '../domain/item.js';
import { toItemDto } from './item.mapper.js';

const collectionIdPipe = new UuidParamPipe('collection_not_found');
const itemIdPipe = new UuidParamPipe('item_not_found');

/** Ítems de una colección propia. El propietario sale siempre del token. */
@Controller('collections/:collectionId/items')
export class ItemsController {
  constructor(
    @Inject(AddItem) private readonly addItem: AddItem,
    @Inject(GetItem) private readonly getItem: GetItem,
    @Inject(UpdateItem) private readonly updateItem: UpdateItem,
    @Inject(DeleteItem) private readonly deleteItem: DeleteItem,
  ) {}

  @Post()
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Body(new ZodValidationPipe(createItemRequestSchema)) body: CreateItemRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<ItemDto> {
    const { kind, ...details } = body;
    const item = unwrapOrThrow(
      await this.addItem.execute({ userId: user.userId, collectionId, kind, details }),
    );
    void reply
      .status(201)
      .header('location', `/api/v1/collections/${collectionId}/items/${item.id}`);
    return withEtag(reply, item);
  }

  @Get(':itemId')
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Param('itemId', itemIdPipe) itemId: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<ItemDto> {
    const item = unwrapOrThrow(
      await this.getItem.execute({ userId: user.userId, collectionId, itemId }),
    );
    return withEtag(reply, item);
  }

  @Patch(':itemId')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Param('itemId', itemIdPipe) itemId: string,
    @Body(new ZodValidationPipe(updateItemRequestSchema)) patch: UpdateItemRequest,
    @Headers('if-match') ifMatch: string | undefined,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<ItemDto> {
    const expectedVersion = expectedVersionFrom(ifMatch);
    const item = unwrapOrThrow(
      await this.updateItem.execute({
        userId: user.userId,
        collectionId,
        itemId,
        patch,
        ...(expectedVersion === undefined ? {} : { expectedVersion }),
      }),
    );
    return withEtag(reply, item);
  }

  @Delete(':itemId')
  @HttpCode(204)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Param('itemId', itemIdPipe) itemId: string,
  ): Promise<void> {
    unwrapOrThrow(await this.deleteItem.execute({ userId: user.userId, collectionId, itemId }));
  }
}

function withEtag(reply: FastifyReply, item: Item): ItemDto {
  void reply.header('etag', versionEtag(item.version));
  return toItemDto(item);
}
