import { Inject, Logger, Module, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import {
  ID_GENERATOR,
  type IdGenerator,
} from '../../shared-kernel/application/ports/id-generator.js';
import type { DomainEvent } from '../../shared-kernel/domain/domain-event.js';
import type { InProcessEventBus } from '../../shared-kernel/infrastructure/in-process-event-bus.js';
import { EVENT_BUS } from '../../shared-kernel/shared-kernel.module.js';
import {
  ListNotifications,
  MarkAllNotificationsRead,
  MarkNotificationRead,
} from './application/notification-use-cases.js';
import { DispatchOutbox, EnqueueEvent } from './application/outbox-use-cases.js';
import { NOTIFICATION_HUB, type NotificationHub } from './application/ports/notification-hub.js';
import {
  NOTIFICATION_REPOSITORY,
  type NotificationRepository,
} from './application/ports/notification-repository.js';
import { OUTBOX_REPOSITORY, type OutboxRepository } from './application/ports/outbox-repository.js';
import { OUTBOX_SCHEDULER, type OutboxScheduler } from './application/ports/outbox-scheduler.js';
import { InProcessNotificationHub } from './infrastructure/in-process-notification-hub.js';
import { DrizzleNotificationRepository } from './infrastructure/persistence/drizzle-notification-repository.js';
import { DrizzleOutboxRepository } from './infrastructure/persistence/drizzle-outbox-repository.js';
import { TimerOutboxScheduler } from './infrastructure/timer-outbox-scheduler.js';
import { NotificationsController } from './interface/notifications.controller.js';

const logger = new Logger('Notifications');

/** Avisos en la app: outbox, procesador y flujo SSE (ADR 041). */
@Module({
  controllers: [NotificationsController],
  providers: [
    {
      provide: OUTBOX_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleOutboxRepository(db),
    },
    {
      provide: NOTIFICATION_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleNotificationRepository(db),
    },
    { provide: NOTIFICATION_HUB, useFactory: () => new InProcessNotificationHub() },
    {
      provide: DispatchOutbox,
      inject: [OUTBOX_REPOSITORY, NOTIFICATION_REPOSITORY, NOTIFICATION_HUB, ID_GENERATOR, CLOCK],
      useFactory: (
        outbox: OutboxRepository,
        notifications: NotificationRepository,
        hub: NotificationHub,
        ids: IdGenerator,
        clock: Clock,
      ) =>
        new DispatchOutbox(outbox, notifications, hub, ids, clock, (message) =>
          logger.error(message),
        ),
    },
    {
      provide: OUTBOX_SCHEDULER,
      inject: [DispatchOutbox],
      useFactory: (dispatch: DispatchOutbox) =>
        new TimerOutboxScheduler(
          () => dispatch.drain(),
          (error) => logger.error({ err: error }, 'Fallo al procesar el outbox'),
        ),
    },
    {
      provide: EnqueueEvent,
      inject: [OUTBOX_REPOSITORY, ID_GENERATOR, OUTBOX_SCHEDULER],
      useFactory: (outbox: OutboxRepository, ids: IdGenerator, scheduler: OutboxScheduler) =>
        new EnqueueEvent(outbox, ids, scheduler),
    },
    {
      provide: ListNotifications,
      inject: [NOTIFICATION_REPOSITORY],
      useFactory: (notifications: NotificationRepository) => new ListNotifications(notifications),
    },
    {
      provide: MarkNotificationRead,
      inject: [NOTIFICATION_REPOSITORY, CLOCK],
      useFactory: (notifications: NotificationRepository, clock: Clock) =>
        new MarkNotificationRead(notifications, clock),
    },
    {
      provide: MarkAllNotificationsRead,
      inject: [NOTIFICATION_REPOSITORY, CLOCK],
      useFactory: (notifications: NotificationRepository, clock: Clock) =>
        new MarkAllNotificationsRead(notifications, clock),
    },
  ],
})
export class NotificationsModule implements OnModuleInit, OnModuleDestroy {
  constructor(
    @Inject(EVENT_BUS) private readonly bus: InProcessEventBus,
    @Inject(EnqueueEvent) private readonly enqueue: EnqueueEvent,
    @Inject(OUTBOX_SCHEDULER) private readonly scheduler: OutboxScheduler,
    @Inject(NOTIFICATION_HUB) private readonly hub: NotificationHub,
  ) {}

  /** Escucha los eventos que producen avisos, los deja en el outbox y arranca el procesador. */
  onModuleInit(): void {
    for (const type of ['FollowCreated', 'CommentPosted']) {
      this.bus.subscribe(type, (event: DomainEvent) => this.enqueue.execute(event));
    }
    if (this.scheduler instanceof TimerOutboxScheduler) {
      this.scheduler.start();
      // Recoge lo que quedó pendiente en un arranque anterior.
      this.scheduler.kick();
    }
  }

  onModuleDestroy(): void {
    if (this.scheduler instanceof TimerOutboxScheduler) this.scheduler.stop();
    this.hub.closeAll();
  }
}
