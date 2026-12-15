import { Module } from '@nestjs/common';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import {
  PROFILE_REPOSITORY,
  type ProfileRepository,
} from './application/ports/profile-repository.js';
import { GetMyProfile, GetPublicProfile, SaveMyProfile } from './application/profile-use-cases.js';
import { DrizzleProfileRepository } from './infrastructure/persistence/drizzle-profile-repository.js';
import { MyProfileController, PublicProfilesController } from './interface/profiles.controller.js';

/** Perfiles públicos de los coleccionistas (ADR 034). */
@Module({
  controllers: [MyProfileController, PublicProfilesController],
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
  ],
  exports: [GetPublicProfile, GetMyProfile],
})
export class ProfilesModule {}
