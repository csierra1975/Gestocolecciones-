import { Module } from '@nestjs/common';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import {
  BLOCK_CHECKER,
  type BlockChecker,
} from '../../shared-kernel/application/ports/block-checker.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import {
  DOMAIN_EVENT_PUBLISHER,
  type DomainEventPublisher,
} from '../../shared-kernel/application/ports/domain-event-publisher.js';
import {
  PROFILE_REPOSITORY,
  type ProfileRepository,
} from './application/ports/profile-repository.js';
import {
  FollowProfile,
  GetFollowCounts,
  GetFollowStatus,
  ListFollowees,
  ListFollows,
  SeverFollows,
  UnfollowProfile,
} from './application/follow-use-cases.js';
import { FOLLOW_REPOSITORY, type FollowRepository } from './application/ports/follow-repository.js';
import {
  FindProfiles,
  GetMyProfile,
  GetPublicProfile,
  SaveMyProfile,
} from './application/profile-use-cases.js';
import { DrizzleFollowRepository } from './infrastructure/persistence/drizzle-follow-repository.js';
import { DrizzleProfileRepository } from './infrastructure/persistence/drizzle-profile-repository.js';
import {
  FollowsController,
  MyProfileController,
  PublicProfilesController,
} from './interface/profiles.controller.js';

/** Perfiles públicos de los coleccionistas (ADR 034) y quién sigue a quién (ADR 036). */
@Module({
  controllers: [MyProfileController, PublicProfilesController, FollowsController],
  providers: [
    {
      provide: PROFILE_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleProfileRepository(db),
    },
    {
      provide: GetMyProfile,
      inject: [PROFILE_REPOSITORY],
      useFactory: (profiles: ProfileRepository) => new GetMyProfile(profiles),
    },
    {
      provide: SaveMyProfile,
      inject: [PROFILE_REPOSITORY, CLOCK],
      useFactory: (profiles: ProfileRepository, clock: Clock) => new SaveMyProfile(profiles, clock),
    },
    {
      provide: GetPublicProfile,
      inject: [PROFILE_REPOSITORY],
      useFactory: (profiles: ProfileRepository) => new GetPublicProfile(profiles),
    },
    {
      provide: FOLLOW_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleFollowRepository(db),
    },
    {
      provide: FollowProfile,
      inject: [PROFILE_REPOSITORY, FOLLOW_REPOSITORY, BLOCK_CHECKER, CLOCK, DOMAIN_EVENT_PUBLISHER],
      useFactory: (
        profiles: ProfileRepository,
        follows: FollowRepository,
        blocks: BlockChecker,
        clock: Clock,
        events: DomainEventPublisher,
      ) => new FollowProfile(profiles, follows, blocks, clock, events),
    },
    {
      provide: SeverFollows,
      inject: [FOLLOW_REPOSITORY],
      useFactory: (follows: FollowRepository) => new SeverFollows(follows),
    },
    {
      provide: UnfollowProfile,
      inject: [PROFILE_REPOSITORY, FOLLOW_REPOSITORY],
      useFactory: (profiles: ProfileRepository, follows: FollowRepository) =>
        new UnfollowProfile(profiles, follows),
    },
    {
      provide: GetFollowStatus,
      inject: [PROFILE_REPOSITORY, FOLLOW_REPOSITORY],
      useFactory: (profiles: ProfileRepository, follows: FollowRepository) =>
        new GetFollowStatus(profiles, follows),
    },
    {
      provide: GetFollowCounts,
      inject: [FOLLOW_REPOSITORY],
      useFactory: (follows: FollowRepository) => new GetFollowCounts(follows),
    },
    {
      provide: ListFollows,
      inject: [PROFILE_REPOSITORY, FOLLOW_REPOSITORY],
      useFactory: (profiles: ProfileRepository, follows: FollowRepository) =>
        new ListFollows(profiles, follows),
    },
    {
      provide: ListFollowees,
      inject: [FOLLOW_REPOSITORY],
      useFactory: (follows: FollowRepository) => new ListFollowees(follows),
    },
    {
      provide: FindProfiles,
      inject: [PROFILE_REPOSITORY],
      useFactory: (profiles: ProfileRepository) => new FindProfiles(profiles),
    },
  ],
  exports: [GetPublicProfile, GetMyProfile, FindProfiles, ListFollowees, SeverFollows],
})
export class ProfilesModule {}
