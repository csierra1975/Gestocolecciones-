import { Inject, Module, type OnModuleInit } from '@nestjs/common';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import {
  ID_GENERATOR,
  type IdGenerator,
} from '../../shared-kernel/application/ports/id-generator.js';
import type { DomainEvent } from '../../shared-kernel/domain/domain-event.js';
import type { InProcessEventBus } from '../../shared-kernel/infrastructure/in-process-event-bus.js';
import { EVENT_BUS } from '../../shared-kernel/shared-kernel.module.js';
import {
  CollectionsModule,
  FindPublicContent,
  type CollectionPublished,
  type ItemAdded,
} from '../collections/index.js';
import { FindProfiles, ListFollowees, ProfilesModule } from '../profiles/index.js';
import {
  ACTIVITY_REPOSITORY,
  type ActivityRepository,
} from './application/ports/activity-repository.js';
import {
  COMMUNITY_LOOKUP,
  PUBLIC_CONTENT_LOOKUP,
  type CommunityLookup,
  type PublicContentLookup,
} from './application/ports/activity-sources.js';
import { GetFeed, GetPortal } from './application/read-activity.js';
import { RecordActivity } from './application/record-activity.js';
import {
  CollectionsPublicContent,
  ProfilesCommunity,
} from './infrastructure/community-adapters.js';
import { DrizzleActivityRepository } from './infrastructure/persistence/drizzle-activity-repository.js';
import { FeedController, PortalController } from './interface/activity.controller.js';

/** Portal de novedades y feed de seguidos, como proyección de eventos (ADR 037). */
@Module({
  imports: [CollectionsModule, ProfilesModule],
  controllers: [PortalController, FeedController],
  providers: [
    {
      provide: ACTIVITY_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleActivityRepository(db),
    },
    {
      provide: PUBLIC_CONTENT_LOOKUP,
      inject: [FindPublicContent],
      useFactory: (find: FindPublicContent) => new CollectionsPublicContent(find),
    },
    {
      provide: COMMUNITY_LOOKUP,
      inject: [FindProfiles, ListFollowees],
      useFactory: (profiles: FindProfiles, followees: ListFollowees) =>
        new ProfilesCommunity(profiles, followees),
    },
    {
      provide: RecordActivity,
      inject: [ACTIVITY_REPOSITORY, ID_GENERATOR],
      useFactory: (entries: ActivityRepository, ids: IdGenerator) =>
        new RecordActivity(entries, ids),
    },
    {
      provide: GetPortal,
      inject: [ACTIVITY_REPOSITORY, PUBLIC_CONTENT_LOOKUP, COMMUNITY_LOOKUP],
      useFactory: (
        entries: ActivityRepository,
        content: PublicContentLookup,
        community: CommunityLookup,
      ) => new GetPortal(entries, content, community),
    },
    {
      provide: GetFeed,
      inject: [ACTIVITY_REPOSITORY, PUBLIC_CONTENT_LOOKUP, COMMUNITY_LOOKUP],
      useFactory: (
        entries: ActivityRepository,
        content: PublicContentLookup,
        community: CommunityLookup,
      ) => new GetFeed(entries, content, community),
    },
  ],
})
export class ActivityModule implements OnModuleInit {
  constructor(
    @Inject(EVENT_BUS) private readonly bus: InProcessEventBus,
    @Inject(RecordActivity) private readonly record: RecordActivity,
  ) {}

  /** Se suscribe a los eventos de collections al arrancar. */
  onModuleInit(): void {
    this.bus.subscribe('ItemAdded', (event: DomainEvent) =>
      this.record.onItemAdded(event as ItemAdded),
    );
    this.bus.subscribe('CollectionPublished', (event: DomainEvent) =>
      this.record.onCollectionPublished(event as CollectionPublished),
    );
  }
}
