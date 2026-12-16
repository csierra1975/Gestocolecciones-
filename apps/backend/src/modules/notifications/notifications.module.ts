import { Inject, Logger, Module, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { APP_CONFIG, type AppConfig } from '../../config/env.schema.js';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import {
  BLOCK_CHECKER,
  type BlockChecker,
} from '../../shared-kernel/application/ports/block-checker.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import {
  ID_GENERATOR,
  type IdGenerator,
} from '../../shared-kernel/application/ports/id-generator.js';
import {
  EMAIL_SENDER,
  type EmailSender,
} from '../../shared-kernel/application/ports/email-sender.js';
import type { DomainEvent } from '../../shared-kernel/domain/domain-event.js';
import type { InProcessEventBus } from '../../shared-kernel/infrastructure/in-process-event-bus.js';
import { FindAccountContact, IdentityModule } from '../identity/index.js';
import { EVENT_BUS } from '../../shared-kernel/shared-kernel.module.js';
import {
  ListNotifications,
  MarkAllNotificationsRead,
  MarkNotificationRead,
} from './application/notification-use-cases.js';
import {
  GetNotificationPreferences,
  UpdateNotificationPreferences,
} from './application/preferences-use-cases.js';
import { NOTIFIABLE_EVENT_TYPES } from './application/notification-rules.js';
import { DispatchOutbox, EnqueueEvent } from './application/outbox-use-cases.js';
import {
  NOTIFICATION_MAILER,
  type NotificationMailer,
} from './application/ports/notification-mailer.js';
import {
  PREFERENCES_REPOSITORY,
  type PreferencesRepository,
} from './application/ports/preferences-repository.js';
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
import { DrizzlePreferencesRepository } from './infrastructure/persistence/drizzle-preferences-repository.js';
import { TemplatedNotificationMailer } from './infrastructure/templated-notification-mailer.js';
import { TimerOutboxScheduler } from './infrastructure/timer-outbox-scheduler.js';
import { NotificationsController } from './interface/notifications.controller.js';
import { NotificationPreferencesController } from './interface/preferences.controller.js';

const logger = new Logger('Notifications');

/** Avisos en la app: outbox, procesador y flujo SSE (ADR 041). */
@Module({
  imports: [IdentityModule],
  controllers: [NotificationsController, NotificationPreferencesController],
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
    {
      provide: PREFERENCES_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzlePreferencesRepository(db),
    },
    {
      provide: NOTIFICATION_MAILER,
      inject: [EMAIL_SENDER, FindAccountContact, APP_CONFIG],
      useFactory: (sender: EmailSender, find: FindAccountContact, config: AppConfig) =>
        new TemplatedNotificationMailer(
          sender,
          { find: (userId) => find.execute({ userId }) },
          config.APP_URL,
        ),
    },
    { provide: NOTIFICATION_HUB, useFactory: () => new InProcessNotificationHub() },
    {
      provide: DispatchOutbox,
      inject: [
        OUTBOX_REPOSITORY,
        NOTIFICATION_REPOSITORY,
        NOTIFICATION_HUB,
        ID_GENERATOR,
        CLOCK,
        BLOCK_CHECKER,
        NOTIFICATION_MAILER,
        PREFERENCES_REPOSITORY,
      ],
      useFactory: (
        outbox: OutboxRepository,
        notifications: NotificationRepository,
        hub: NotificationHub,
        ids: IdGenerator,
        clock: Clock,
        blocks: BlockChecker,
        mailer: NotificationMailer,
        preferences: PreferencesRepository,
      ) =>
        new DispatchOutbox(
          outbox,
          notifications,
          hub,
          ids,
          clock,
          blocks,
          (message) => logger.error(message),
          { mailer, preferences },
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
      provide: GetNotificationPreferences,
      inject: [PREFERENCES_REPOSITORY, CLOCK],
      useFactory: (preferences: PreferencesRepository, clock: Clock) =>
        new GetNotificationPreferences(preferences, clock),
    },
    {
      provide: UpdateNotificationPreferences,
      inject: [PREFERENCES_REPOSITORY, CLOCK],
      useFactory: (preferences: PreferencesRepository, clock: Clock) =>
        new UpdateNotificationPreferences(preferences, clock),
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
    for (const type of NOTIFIABLE_EVENT_TYPES) {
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
