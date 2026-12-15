import { Module } from '@nestjs/common';
import {
  CollectionsModule,
  GetSharedCollection,
  ListPublicCollections,
} from '../collections/index.js';
import { GetMyProfile, GetPublicProfile, ProfilesModule } from '../profiles/index.js';
import { GetPublicCollection, ListProfileCollections } from './application/showcase.use-cases.js';
import {
  ProfileCollectionsController,
  PublicCollectionsController,
} from './interface/showcase.controller.js';

/**
 * Vistas públicas de colecciones e ítems (ADR 035). Solo lee, a través de los casos de uso
 * que exportan collections y profiles; no tiene tablas propias.
 */
@Module({
  imports: [CollectionsModule, ProfilesModule],
  controllers: [ProfileCollectionsController, PublicCollectionsController],
  providers: [
    {
      provide: ListProfileCollections,
      inject: [GetPublicProfile, ListPublicCollections],
      useFactory: (profiles: GetPublicProfile, collections: ListPublicCollections) =>
        new ListProfileCollections(profiles, collections),
    },
    {
      provide: GetPublicCollection,
      inject: [GetSharedCollection, GetMyProfile],
      useFactory: (collections: GetSharedCollection, profiles: GetMyProfile) =>
        new GetPublicCollection(collections, profiles),
    },
  ],
})
export class ShowcaseModule {}
