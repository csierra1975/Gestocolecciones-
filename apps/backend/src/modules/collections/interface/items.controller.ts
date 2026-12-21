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
  Query,
  Res,
} from '@nestjs/common';
import {
  ATTRIBUTE_FILTER_PREFIX,
  CUSTOM_FIELD_FILTER_PREFIX,
  createItemRequestSchema,
  listItemsQuerySchema,
  type ItemPage,
  updateItemRequestSchema,
  type CreateItemRequest,
  type Item as ItemDto,
  type UpdateItemRequest,
} from '@gestocolecciones/contracts';
import type { FastifyReply } from 'fastify';
import * as z from 'zod';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { ValidationError } from '../../../shared-kernel/domain/domain-error.js';
import {
  DomainException,
  unwrapOrThrow,
} from '../../../shared-kernel/interface/http/domain-exception.js';
import { expectedVersionFrom, versionEtag } from '../../../shared-kernel/interface/http/etag.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import { AddItem } from '../application/add-item.use-case.js';
import { DeleteItem } from '../application/delete-item.use-case.js';
import { GetItem } from '../application/get-item.use-case.js';
import { BrowseItems } from '../application/browse-items.use-case.js';
import { UpdateItem } from '../application/update-item.use-case.js';
import type { Item } from '../domain/item.js';
import { decodeCursor, encodeCursor } from './item-cursor.js';
import { toItemDto, toListedItemDto } from './item.mapper.js';
import { RateLimit } from '../../../shared-kernel/interface/http/rate-limit.js';

const collectionIdPipe = new UuidParamPipe('collection_not_found');
const itemIdPipe = new UuidParamPipe('item_not_found');
const listQueryPipe = new ZodValidationPipe(listItemsQuerySchema);
const attributeValuePipe = new ZodValidationPipe(z.string().max(100));
/** Filtros por campo (`attr.*` y `cf.*`) que admite un listado: más no aportan y encarecen la consulta. */
export const MAX_FIELD_FILTERS = 10;

/** Ítems de una colección propia. El propietario sale siempre del token. */
@Controller('collections/:collectionId/items')
export class ItemsController {
  constructor(
    @Inject(AddItem) private readonly addItem: AddItem,
    @Inject(BrowseItems) private readonly browseItems: BrowseItems,
    @Inject(GetItem) private readonly getItem: GetItem,
    @Inject(UpdateItem) private readonly updateItem: UpdateItem,
    @Inject(DeleteItem) private readonly deleteItem: DeleteItem,
  ) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Query() rawQuery: Record<string, unknown>,
  ): Promise<ItemPage> {
    const attributes: Record<string, string> = {};
    const customValues: Record<string, string> = {};
    const rest: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(rawQuery)) {
      if (key.startsWith(ATTRIBUTE_FILTER_PREFIX)) {
        attributes[key.slice(ATTRIBUTE_FILTER_PREFIX.length)] = attributeValuePipe.transform(value);
      } else if (key.startsWith(CUSTOM_FIELD_FILTER_PREFIX)) {
        customValues[key.slice(CUSTOM_FIELD_FILTER_PREFIX.length)] =
          attributeValuePipe.transform(value);
      } else {
        rest[key] = value;
      }
    }
    if (Object.keys(attributes).length + Object.keys(customValues).length > MAX_FIELD_FILTERS) {
      throw new DomainException(new ValidationError([{ path: 'query', code: 'too_many_filters' }]));
    }
    const query = listQueryPipe.transform(rest);
    const page = unwrapOrThrow(
      await this.browseItems.execute({
        userId: user.userId,
        collectionId,
        filters: {
          ...(query.kind ? { kind: query.kind } : {}),
          ...(query.platform ? { platformId: query.platform } : {}),
          ...(query.status ? { status: query.status } : {}),
          ...(query.q ? { q: query.q } : {}),
          attributes,
          customValues,
        },
        sort: { field: query.sort, direction: query.order },
        groupBy: query.group ?? null,
        limit: query.limit,
        ...(query.cursor ? { after: decodeCursor(query.cursor) } : {}),
      }),
    );
    return {
      items: page.items.map(toListedItemDto),
      groups: page.groups.map((group) => ({ ...group })),
      nextCursor: page.next ? encodeCursor(page.next) : null,
    };
  }

  @Post()
  @RateLimit({ name: 'item-create', by: 'user', limit: 600, windowSeconds: 3600 })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Body(new ZodValidationPipe(createItemRequestSchema)) body: CreateItemRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<ItemDto> {
    const { kind, metadata, ...details } = body;
    const item = unwrapOrThrow(
      await this.addItem.execute({ userId: user.userId, collectionId, kind, details, metadata }),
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
