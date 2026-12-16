import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import {
  achievementCodeSchema,
  listNotificationsQuerySchema,
  type AchievementCode,
  type Notification as NotificationDto,
  type NotificationPage,
} from '@gestocolecciones/contracts';
import type { FastifyReply, FastifyRequest } from 'fastify';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import {
  ListNotifications,
  MarkAllNotificationsRead,
  MarkNotificationRead,
  type NotificationsView,
} from '../application/notification-use-cases.js';
import { NOTIFICATION_HUB, type NotificationHub } from '../application/ports/notification-hub.js';
import type { Notification } from '../domain/notification.js';
import { decodeNotificationCursor, encodeNotificationCursor } from './notification-cursor.js';

type ListQuery = ReturnType<typeof listNotificationsQuerySchema.parse>;

/** Una conexión SSE vive como mucho esto: el cliente se reconecta con un token renovado. */
export const STREAM_MAX_LIFETIME_MS = 10 * 60 * 1000;
export const STREAM_HEARTBEAT_MS = 25_000;

@Controller('me/notifications')
export class NotificationsController {
  constructor(
    @Inject(ListNotifications) private readonly list: ListNotifications,
    @Inject(MarkNotificationRead) private readonly markRead: MarkNotificationRead,
    @Inject(MarkAllNotificationsRead) private readonly markAll: MarkAllNotificationsRead,
    @Inject(NOTIFICATION_HUB) private readonly hub: NotificationHub,
  ) {}

  @Get()
  async page(
    @CurrentUser() user: AuthenticatedUser,
    @Query(new ZodValidationPipe(listNotificationsQuerySchema)) query: ListQuery,
  ): Promise<NotificationPage> {
    return toPageDto(
      await this.list.execute({
        userId: user.userId,
        limit: query.limit,
        ...(query.cursor ? { after: decodeNotificationCursor(query.cursor) } : {}),
      }),
    );
  }

  /**
   * Flujo SSE de avisos nuevos. Va con `Authorization: Bearer` como el resto de la API (por
   * eso el cliente usa fetch y no EventSource). Un latido cada 25 s mantiene viva la conexión
   * y vence a los 10 minutos.
   */
  @Get('stream')
  stream(
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: FastifyRequest,
    @Res() reply: FastifyReply,
  ): void {
    reply.hijack();
    const raw = reply.raw;
    raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      // nginx no debe acumular el flujo.
      'X-Accel-Buffering': 'no',
    });
    raw.write('retry: 5000\n: conectado\n\n');

    const finish = (): void => {
      clearInterval(heartbeat);
      clearTimeout(lifetime);
      unsubscribe();
      if (!raw.writableEnded) raw.end();
    };
    const unsubscribe = this.hub.subscribe(user.userId, {
      send: (notification, unread) => {
        const payload = JSON.stringify({ notification: toDto(notification, false), unread });
        raw.write(`event: notification\ndata: ${payload}\n\n`);
      },
      close: finish,
    });
    const heartbeat = setInterval(() => raw.write(': latido\n\n'), STREAM_HEARTBEAT_MS);
    const lifetime = setTimeout(finish, STREAM_MAX_LIFETIME_MS);
    request.raw.on('close', finish);
  }

  @Post('read')
  @HttpCode(HttpStatus.NO_CONTENT)
  async readAll(@CurrentUser() user: AuthenticatedUser): Promise<void> {
    await this.markAll.execute({ userId: user.userId });
  }

  @Put(':id/read')
  @HttpCode(HttpStatus.NO_CONTENT)
  async read(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', new UuidParamPipe('notification_not_found')) id: string,
  ): Promise<void> {
    unwrapOrThrow(await this.markRead.execute({ userId: user.userId, id }));
  }
}

function toPageDto(view: NotificationsView): NotificationPage {
  return {
    items: view.items.map(({ notification, read }) => toDto(notification, read)),
    nextCursor: view.next ? encodeNotificationCursor(view.next) : null,
    unread: view.unread,
  };
}

const achievementOf = (code: string | null | undefined): AchievementCode | null => {
  const parsed = achievementCodeSchema.safeParse(code);
  return parsed.success ? parsed.data : null;
};

/** Campo a campo: el id de la destinataria y el del evento no salen. */
function toDto(notification: Notification, read: boolean): NotificationDto {
  const p = notification.toProps();
  return {
    id: p.id,
    type: p.type,
    createdAt: p.createdAt.toISOString(),
    read,
    actor: { handle: p.payload.actor.handle, displayName: p.payload.actor.displayName },
    collectionId: p.payload.collectionId,
    itemId: p.payload.itemId,
    adId: p.payload.adId ?? null,
    adTitle: p.payload.adTitle ?? null,
    achievement: achievementOf(p.payload.achievement),
  };
}
