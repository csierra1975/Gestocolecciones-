import { Module } from '@nestjs/common';
import { DRIZZLE, type Database } from '../../infrastructure/database/database.module.js';
import { CLOCK, type Clock } from '../../shared-kernel/application/ports/clock.js';
import {
  ID_GENERATOR,
  type IdGenerator,
} from '../../shared-kernel/application/ports/id-generator.js';
import { GetCollectionType, TypeSystemModule } from '../type-system/index.js';
import { CreateCollection } from './application/create-collection.use-case.js';
import { DeleteCollection } from './application/delete-collection.use-case.js';
import { GetCollection } from './application/get-collection.use-case.js';
import { ListCollections } from './application/list-collections.use-case.js';
import {
  COLLECTION_REPOSITORY,
  type CollectionRepository,
} from './application/ports/collection-repository.js';
import { UpdateCollection } from './application/update-collection.use-case.js';
import { DrizzleCollectionRepository } from './infrastructure/persistence/drizzle-collection-repository.js';
import { CollectionsController } from './interface/collections.controller.js';

@Module({
  imports: [TypeSystemModule],
  controllers: [CollectionsController],
  providers: [
    {
      provide: COLLECTION_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleCollectionRepository(db),
    },
    {
      provide: CreateCollection,
      inject: [GetCollectionType, COLLECTION_REPOSITORY, ID_GENERATOR, CLOCK],
      useFactory: (
        types: GetCollectionType,
        repo: CollectionRepository,
        ids: IdGenerator,
        clock: Clock,
      ) => new CreateCollection(types, repo, ids, clock),
    },
    {
      provide: ListCollections,
      inject: [COLLECTION_REPOSITORY],
      useFactory: (repo: CollectionRepository) => new ListCollections(repo),
    },
    {
      provide: GetCollection,
      inject: [COLLECTION_REPOSITORY],
      useFactory: (repo: CollectionRepository) => new GetCollection(repo),
    },
    {
      provide: UpdateCollection,
      inject: [COLLECTION_REPOSITORY, CLOCK],
      useFactory: (repo: CollectionRepository, clock: Clock) => new UpdateCollection(repo, clock),
    },
    {
      provide: DeleteCollection,
      inject: [COLLECTION_REPOSITORY],
      useFactory: (repo: CollectionRepository) => new DeleteCollection(repo),
    },
  ],
})
export class CollectionsModule {}
