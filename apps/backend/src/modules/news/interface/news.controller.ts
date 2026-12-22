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
  createNewsSourceRequestSchema,
  listNewsQuerySchema,
  type CreateNewsSourceRequest,
  type NewsPage,
  type NewsSource as NewsSourceDto,
  type NewsSourceList,
  type RefreshNewsSourceResponse,
} from '@gestocolecciones/contracts';
import {
  CurrentUser,
  Public,
  Roles,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import {
  DeleteNewsSource,
  ListNews,
  ListNewsSources,
  RefreshNewsSource,
  RegisterNewsSource,
} from '../application/news-use-cases.js';
import type { NewsSource } from '../domain/news-source.js';
import { decodeCursor, encodeCursor } from './news-cursor.js';

const sourceIdPipe = new UuidParamPipe('news_source_not_found');
const listPipe = new ZodValidationPipe(listNewsQuerySchema);
const createPipe = new ZodValidationPipe(createNewsSourceRequestSchema);

const toSourceDto = (source: NewsSource): NewsSourceDto => {
  const p = source.toProps();
  return {
    id: p.id,
    name: p.name,
    url: p.url,
    lastFetchedAt: p.lastFetchedAt?.toISOString() ?? null,
    lastError: p.lastError,
    consecutiveFailures: p.consecutiveFailures,
    createdAt: p.createdAt.toISOString(),
  };
};

/** Las noticias son públicas: solo título, resumen en texto plano y enlace al original. */
@Controller('news')
export class NewsController {
  constructor(@Inject(ListNews) private readonly list: ListNews) {}

  @Public()
  @Get()
  async news(
    @Query(listPipe) query: ReturnType<typeof listNewsQuerySchema.parse>,
  ): Promise<NewsPage> {
    const page = await this.list.execute({
      sourceId: query.sourceId,
      limit: query.limit,
      after: query.cursor ? decodeCursor(query.cursor) : undefined,
    });
    return {
      items: page.items.map((i) => ({
        id: i.id,
        title: i.title,
        summary: i.summary,
        url: i.url,
        author: i.author,
        source: { id: i.sourceId, name: i.sourceName },
        publishedAt: i.publishedAt.toISOString(),
      })),
      nextCursor: page.next ? encodeCursor(page.next) : null,
    };
  }
}

/** Gestión de fuentes: solo administradores. */
@Roles('admin')
@Controller('admin/news/sources')
export class NewsSourcesController {
  constructor(
    @Inject(RegisterNewsSource) private readonly register: RegisterNewsSource,
    @Inject(ListNewsSources) private readonly list: ListNewsSources,
    @Inject(DeleteNewsSource) private readonly remove: DeleteNewsSource,
    @Inject(RefreshNewsSource) private readonly refresh: RefreshNewsSource,
  ) {}

  @Get()
  async sources(): Promise<NewsSourceList> {
    return { items: (await this.list.execute()).map(toSourceDto) };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body(createPipe) body: CreateNewsSourceRequest,
  ): Promise<NewsSourceDto> {
    return toSourceDto(
      unwrapOrThrow(await this.register.execute({ ...body, actorId: user.userId })),
    );
  }

  @Post(':id/refresh')
  @HttpCode(HttpStatus.OK)
  async refreshOne(@Param('id', sourceIdPipe) id: string): Promise<RefreshNewsSourceResponse> {
    const outcome = unwrapOrThrow(await this.refresh.execute({ sourceId: id }));
    return { source: toSourceDto(outcome.source), added: outcome.added };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', sourceIdPipe) id: string,
  ): Promise<void> {
    unwrapOrThrow(await this.remove.execute({ actorId: user.userId, sourceId: id }));
  }
}
