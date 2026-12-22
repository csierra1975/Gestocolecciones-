import { Module } from '@nestjs/common';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import {
  ID_GENERATOR,
  type IdGenerator,
} from '../../shared-kernel/application/ports/id-generator.js';
import { BrowseItems, CollectionsModule, GetCollection } from '../collections/index.js';
import { GetWorkDefinition, TypeSystemModule } from '../type-system/index.js';
import {
  HOLDINGS,
  SET_REPOSITORY,
  type Holdings,
  type SetRepository,
} from './application/ports/ports.js';
import {
  CreateSet,
  DeleteSet,
  GetSet,
  HasCompletedSet,
  ListSets,
  UpdateSet,
} from './application/set-use-cases.js';
import { DrizzleSetRepository } from './infrastructure/persistence/drizzle-set-repository.js';
import { CollectionHoldings } from './infrastructure/sets-adapters.js';
import { SetsController } from './interface/sets.controller.js';

/** Sets por completar, con su progreso frente a la colección (ADR 052). */
@Module({
  imports: [CollectionsModule, TypeSystemModule],
  controllers: [SetsController],
  exports: [HasCompletedSet],
  providers: [
    {
      provide: SET_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleSetRepository(db),
    },
    {
      provide: HOLDINGS,
      inject: [GetCollection, BrowseItems, GetWorkDefinition],
      useFactory: (collections: GetCollection, items: BrowseItems, works: GetWorkDefinition) =>
        new CollectionHoldings(collections, items, works),
    },
    {
      provide: CreateSet,
      inject: [SET_REPOSITORY, HOLDINGS, ID_GENERATOR, CLOCK],
      useFactory: (sets: SetRepository, holdings: Holdings, ids: IdGenerator, clock: Clock) =>
        new CreateSet(sets, holdings, ids, clock),
    },
    {
      provide: UpdateSet,
      inject: [SET_REPOSITORY, HOLDINGS],
      useFactory: (sets: SetRepository, holdings: Holdings) => new UpdateSet(sets, holdings),
    },
    {
      provide: GetSet,
      inject: [SET_REPOSITORY, HOLDINGS],
      useFactory: (sets: SetRepository, holdings: Holdings) => new GetSet(sets, holdings),
    },
    {
      provide: HasCompletedSet,
      inject: [SET_REPOSITORY, HOLDINGS],
      useFactory: (sets: SetRepository, holdings: Holdings) => new HasCompletedSet(sets, holdings),
    },
    {
      provide: ListSets,
      inject: [SET_REPOSITORY, HOLDINGS],
      useFactory: (sets: SetRepository, holdings: Holdings) => new ListSets(sets, holdings),
    },
    {
      provide: DeleteSet,
      inject: [SET_REPOSITORY],
      useFactory: (sets: SetRepository) => new DeleteSet(sets),
    },
  ],
})
export class SetsModule {}
