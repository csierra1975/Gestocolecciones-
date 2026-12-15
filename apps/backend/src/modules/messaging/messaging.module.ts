import { Module } from '@nestjs/common';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import {
  ID_GENERATOR,
  type IdGenerator,
} from '../../shared-kernel/application/ports/id-generator.js';
import {
  RATE_LIMITER,
  type RateLimiter,
} from '../../shared-kernel/application/ports/rate-limiter.js';
import { FindProfiles, GetPublicProfile, ProfilesModule } from '../profiles/index.js';
import {
  ListConversations,
  ListMessages,
  MarkConversationRead,
  SendMessage,
  StartConversation,
} from './application/messaging-use-cases.js';
import { DIRECTORY, type Directory } from './application/ports/directory.js';
import {
  MESSAGING_REPOSITORY,
  type MessagingRepository,
} from './application/ports/messaging-repository.js';
import { ProfilesDirectory } from './infrastructure/profiles-directory.js';
import { DrizzleMessagingRepository } from './infrastructure/persistence/drizzle-messaging-repository.js';
import { MessagingController } from './interface/messaging.controller.js';

/** Mensajes privados entre dos personas (ADR 042). */
@Module({
  imports: [ProfilesModule],
  controllers: [MessagingController],
  providers: [
    {
      provide: MESSAGING_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleMessagingRepository(db),
    },
    {
      provide: DIRECTORY,
      inject: [FindProfiles, GetPublicProfile],
      useFactory: (find: FindProfiles, get: GetPublicProfile) => new ProfilesDirectory(find, get),
    },
    {
      provide: StartConversation,
      inject: [MESSAGING_REPOSITORY, DIRECTORY, RATE_LIMITER, ID_GENERATOR, CLOCK],
      useFactory: (
        repository: MessagingRepository,
        directory: Directory,
        limiter: RateLimiter,
        ids: IdGenerator,
        clock: Clock,
      ) => new StartConversation(repository, directory, limiter, ids, clock),
    },
    {
      provide: SendMessage,
      inject: [MESSAGING_REPOSITORY, DIRECTORY, RATE_LIMITER, ID_GENERATOR, CLOCK],
      useFactory: (
        repository: MessagingRepository,
        directory: Directory,
        limiter: RateLimiter,
        ids: IdGenerator,
        clock: Clock,
      ) => new SendMessage(repository, directory, limiter, ids, clock),
    },
    {
      provide: ListConversations,
      inject: [MESSAGING_REPOSITORY, DIRECTORY],
      useFactory: (repository: MessagingRepository, directory: Directory) =>
        new ListConversations(repository, directory),
    },
    {
      provide: ListMessages,
      inject: [MESSAGING_REPOSITORY],
      useFactory: (repository: MessagingRepository) => new ListMessages(repository),
    },
    {
      provide: MarkConversationRead,
      inject: [MESSAGING_REPOSITORY, CLOCK],
      useFactory: (repository: MessagingRepository, clock: Clock) =>
        new MarkConversationRead(repository, clock),
    },
  ],
})
export class MessagingModule {}
