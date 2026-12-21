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
  Put,
  Post,
  Res,
} from '@nestjs/common';
import {
  createCollectionRequestSchema,
  updateCollectionRequestSchema,
  updateCustomFieldsRequestSchema,
  type UpdateCustomFieldsRequest,
  type Collection as CollectionDto,
  type CollectionList,
  type CollectionStats as CollectionStatsDto,
  type CreateCollectionRequest,
  type UpdateCollectionRequest,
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
import { CreateCollection } from '../application/create-collection.use-case.js';
import { DeleteCollection } from '../application/delete-collection.use-case.js';
import { GetCollection } from '../application/get-collection.use-case.js';
import { GetCollectionStats } from '../application/get-collection-stats.use-case.js';
import { RenewShareLink } from '../application/renew-share-link.use-case.js';
import { ListCollections } from '../application/list-collections.use-case.js';
import { UpdateCustomFields } from '../application/update-custom-fields.use-case.js';
import { UpdateCollection } from '../application/update-collection.use-case.js';
import type { Collection } from '../domain/collection.js';
import { toCollectionDto } from './collection.mapper.js';
import { RateLimit } from '../../../shared-kernel/interface/http/rate-limit.js';

const collectionId = new UuidParamPipe('collection_not_found');

/** Colecciones del usuario autenticado. El propietario sale siempre del token. */
@Controller('collections')
export class CollectionsController {
  constructor(
    @Inject(CreateCollection) private readonly createCollection: CreateCollection,
    @Inject(ListCollections) private readonly listCollections: ListCollections,
    @Inject(GetCollection) private readonly getCollection: GetCollection,
    @Inject(UpdateCollection) private readonly updateCollection: UpdateCollection,
    @Inject(RenewShareLink) private readonly renewShareLink: RenewShareLink,
    @Inject(UpdateCustomFields) private readonly updateCustomFields: UpdateCustomFields,
    @Inject(DeleteCollection) private readonly deleteCollection: DeleteCollection,
    @Inject(GetCollectionStats) private readonly getStats: GetCollectionStats,
  ) {}

  @Get()
  async list(@CurrentUser() user: AuthenticatedUser): Promise<CollectionList> {
    const collections = await this.listCollections.execute({ userId: user.userId });
    return { items: collections.map(toCollectionDto) };
  }

  @Post()
  @RateLimit({ name: 'collection-create', by: 'user', limit: 30, windowSeconds: 3600 })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(new ZodValidationPipe(createCollectionRequestSchema)) body: CreateCollectionRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<CollectionDto> {
    const created = unwrapOrThrow(
      await this.createCollection.execute({ userId: user.userId, ...body }),
    );
    void reply.status(201).header('location', `/api/v1/collections/${created.id}`);
    return withEtag(reply, created);
  }

  @Get(':collectionId')
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionId) id: string,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<CollectionDto> {
    const found = unwrapOrThrow(
      await this.getCollection.execute({ userId: user.userId, collectionId: id }),
    );
    return withEtag(reply, found);
  }

  @Patch(':collectionId')
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionId) id: string,
    @Body(new ZodValidationPipe(updateCollectionRequestSchema)) changes: UpdateCollectionRequest,
    @Headers('if-match') ifMatch: string | undefined,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<CollectionDto> {
    const expectedVersion = expectedVersionFrom(ifMatch);
    const updated = unwrapOrThrow(
      await this.updateCollection.execute({
        userId: user.userId,
        collectionId: id,
        changes,
        ...(expectedVersion === undefined ? {} : { expectedVersion }),
      }),
    );
    return withEtag(reply, updated);
  }

  @Post(':collectionId/share-link')
  @HttpCode(200)
  async renewLink(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionId) id: string,
    @Headers('if-match') ifMatch: string | undefined,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<CollectionDto> {
    const expectedVersion = expectedVersionFrom(ifMatch);
    const renewed = unwrapOrThrow(
      await this.renewShareLink.execute({
        userId: user.userId,
        collectionId: id,
        ...(expectedVersion === undefined ? {} : { expectedVersion }),
      }),
    );
    return withEtag(reply, renewed);
  }

  @Get(':collectionId/stats')
  async stats(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionId) id: string,
  ): Promise<CollectionStatsDto> {
    const stats = unwrapOrThrow(
      await this.getStats.execute({ userId: user.userId, collectionId: id }),
    );
    return {
      ...stats,
      byStatus: [...stats.byStatus],
      byKind: [...stats.byKind],
      byPlatform: [...stats.byPlatform],
      byGrade: [...stats.byGrade],
      spent: [...stats.spent],
      customMoney: stats.customMoney.map(({ key, totals }) => ({ key, totals: [...totals] })),
      addedByMonth: [...stats.addedByMonth],
      converted: stats.converted && {
        ...stats.converted,
        rates: [...stats.converted.rates],
        spent: {
          ...stats.converted.spent,
          missingCurrencies: [...stats.converted.spent.missingCurrencies],
        },
        customMoney: stats.converted.customMoney.map(({ key, total }) => ({
          key,
          total: { ...total, missingCurrencies: [...total.missingCurrencies] },
        })),
      },
    };
  }

  @Put(':collectionId/custom-fields')
  async replaceCustomFields(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionId) id: string,
    @Body(new ZodValidationPipe(updateCustomFieldsRequestSchema)) body: UpdateCustomFieldsRequest,
    @Headers('if-match') ifMatch: string | undefined,
    @Res({ passthrough: true }) reply: FastifyReply,
  ): Promise<CollectionDto> {
    const expectedVersion = expectedVersionFrom(ifMatch);
    const updated = unwrapOrThrow(
      await this.updateCustomFields.execute({
        userId: user.userId,
        collectionId: id,
        fields: body.fields,
        ...(expectedVersion === undefined ? {} : { expectedVersion }),
      }),
    );
    return withEtag(reply, updated);
  }

  @Delete(':collectionId')
  @HttpCode(204)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('collectionId', collectionId) id: string,
  ): Promise<void> {
    unwrapOrThrow(await this.deleteCollection.execute({ userId: user.userId, collectionId: id }));
  }
}

function withEtag(reply: FastifyReply, collection: Collection): CollectionDto {
  void reply.header('etag', versionEtag(collection.version));
  return toCollectionDto(collection);
}
