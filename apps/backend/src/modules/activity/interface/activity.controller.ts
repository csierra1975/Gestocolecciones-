import { Controller, Get, Header, Inject, Query } from '@nestjs/common';
import {
  listActivityQuerySchema,
  type ActivityEntry as ActivityEntryDto,
  type ActivityPage,
} from '@gestocolecciones/contracts';
import {
  CurrentUser,
  Public,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import {
  GetFeed,
  GetPortal,
  type ActivityView,
  type ActivityViewPage,
} from '../application/read-activity.js';
import { decodeActivityCursor, encodeActivityCursor } from './activity-cursor.js';

type ListQuery = ReturnType<typeof listActivityQuerySchema.parse>;
const listQueryPipe = new ZodValidationPipe(listActivityQuerySchema);

/** Portal de novedades: público y cacheable un minuto (ADR 037). */
@Public()
@Controller('portal')
export class PortalController {
  constructor(@Inject(GetPortal) private readonly getPortal: GetPortal) {}

  @Get()
  @Header('Cache-Control', 'public, max-age=60')
  async list(@Query(listQueryPipe) query: ListQuery): Promise<ActivityPage> {
    return toPageDto(
      await this.getPortal.execute({
        limit: query.limit,
        ...(query.cursor ? { after: decodeActivityCursor(query.cursor) } : {}),
      }),
    );
  }
}

/** Feed de la persona autenticada: novedades de quien sigue. */
@Controller('me/feed')
export class FeedController {
  constructor(@Inject(GetFeed) private readonly getFeed: GetFeed) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(listQueryPipe) query: ListQuery,
  ): Promise<ActivityPage> {
    return toPageDto(
      await this.getFeed.execute({
        userId: user.userId,
        limit: query.limit,
        ...(query.cursor ? { after: decodeActivityCursor(query.cursor) } : {}),
      }),
    );
  }
}

function toPageDto(page: ActivityViewPage): ActivityPage {
  return {
    items: page.entries.map(toEntryDto),
    nextCursor: page.next ? encodeActivityCursor(page.next) : null,
  };
}

/** Campo a campo: el id de la persona no sale, solo su alias. */
function toEntryDto(view: ActivityView): ActivityEntryDto {
  return {
    id: view.id,
    type: view.type,
    occurredAt: view.occurredAt.toISOString(),
    actor: { handle: view.actor.handle, displayName: view.actor.displayName },
    collection: { id: view.collection.id, name: view.collection.name },
    items: view.items.map((item) => ({
      id: item.id,
      title: item.title,
      kind: item.kind,
      platformId: item.platformId,
    })),
    itemCount: view.itemCount,
  };
}
