import { Controller, Get, Inject, Param, Query } from '@nestjs/common';
import {
  listPublicItemsQuerySchema,
  type PublicCollection,
  type PublicCollectionList,
  type PublicItem,
  type PublicItemPage,
} from '@gestocolecciones/contracts';
import { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import { Public } from '../../../shared-kernel/interface/http/auth-context.js';
import {
  DomainException,
  unwrapOrThrow,
} from '../../../shared-kernel/interface/http/domain-exception.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import {
  decodeCursor,
  encodeCursor,
  GetSharedItem,
  ListSharedItems,
} from '../../collections/index.js';
import { GetPublicCollection, ListProfileCollections } from '../application/showcase.use-cases.js';
import {
  toPublicCollectionDto,
  toPublicCollectionSummaryDto,
  toPublicItemDto,
} from './showcase.mapper.js';

/** Un alias más largo que esto no existe (el máximo más una posible «@»). */
const HANDLE_PARAM_MAX = 31;

const collectionIdPipe = new UuidParamPipe('collection_not_found');
const listQueryPipe = new ZodValidationPipe(listPublicItemsQuerySchema);

/** Colecciones públicas de un perfil. Sin cuenta. */
@Public()
@Controller('profiles/:handle/collections')
export class ProfileCollectionsController {
  constructor(
    @Inject(ListProfileCollections) private readonly listCollections: ListProfileCollections,
  ) {}

  @Get()
  async list(@Param('handle') handle: string): Promise<PublicCollectionList> {
    if (handle.length > HANDLE_PARAM_MAX) {
      throw new DomainException(new NotFoundError('profile_not_found'));
    }
    const found = unwrapOrThrow(await this.listCollections.execute({ handle }));
    return {
      items: found.collections.map(toPublicCollectionSummaryDto),
      totals: { ...found.totals },
    };
  }
}

/**
 * Colecciones compartidas (por enlace o públicas) y sus ítems no ocultos. Sin cuenta. Una
 * colección privada responde igual que una que no existe: 404.
 */
@Public()
@Controller('public/collections/:collectionId')
export class PublicCollectionsController {
  constructor(
    @Inject(GetPublicCollection) private readonly getCollection: GetPublicCollection,
    @Inject(ListSharedItems) private readonly listItems: ListSharedItems,
    @Inject(GetSharedItem) private readonly getItem: GetSharedItem,
  ) {}

  @Get()
  async get(
    @Param('collectionId', collectionIdPipe) collectionId: string,
  ): Promise<PublicCollection> {
    const found = unwrapOrThrow(await this.getCollection.execute({ collectionId }));
    return toPublicCollectionDto(found.shared, found.owner);
  }

  @Get('items')
  async items(
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Query(listQueryPipe) query: ReturnType<typeof listPublicItemsQuerySchema.parse>,
  ): Promise<PublicItemPage> {
    const page = unwrapOrThrow(
      await this.listItems.execute({
        collectionId,
        sort: { field: query.sort, direction: query.order },
        limit: query.limit,
        ...(query.cursor ? { after: decodeCursor(query.cursor) } : {}),
      }),
    );
    return {
      items: page.items.map(toPublicItemDto),
      nextCursor: page.next ? encodeCursor(page.next) : null,
    };
  }

  @Get('items/:itemId')
  async item(
    @Param('collectionId', collectionIdPipe) collectionId: string,
    @Param('itemId', new UuidParamPipe('item_not_found')) itemId: string,
  ): Promise<PublicItem> {
    return toPublicItemDto(unwrapOrThrow(await this.getItem.execute({ collectionId, itemId })));
  }
}
