import { Module } from '@nestjs/common';
import {
  CollectionsModule,
  GetSharedCollection,
  GetSharedItem,
  ListPublicCollections,
} from '../collections/index.js';
import { GetMyProfile, GetPublicProfile, ProfilesModule } from '../profiles/index.js';
import {
  GetSharePreview,
  RenderShareCard,
  SHARE_CARD_RENDERER,
  type ShareCardRenderer,
} from './application/share.use-cases.js';
import { GetPublicCollection, ListProfileCollections } from './application/showcase.use-cases.js';
import { CachingShareCardRenderer } from './infrastructure/caching-share-card-renderer.js';
import { SatoriShareCardRenderer } from './infrastructure/satori-share-card-renderer.js';
import {
  ProfileCollectionsController,
  PublicCollectionsController,
} from './interface/showcase.controller.js';
import { ShareController } from './interface/share.controller.js';

/**
 * Vistas públicas de colecciones e ítems (ADR 035) y sus páginas y tarjetas para redes
 * (ADR 061). Solo lee, a través de los casos de uso que exportan collections y profiles; no
 * tiene tablas propias.
 */
@Module({
  imports: [CollectionsModule, ProfilesModule],
  controllers: [ProfileCollectionsController, PublicCollectionsController, ShareController],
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
    {
      provide: SHARE_CARD_RENDERER,
      useFactory: () => new CachingShareCardRenderer(new SatoriShareCardRenderer()),
    },
    {
      provide: GetSharePreview,
      inject: [GetPublicCollection, GetSharedItem],
      useFactory: (collections: GetPublicCollection, items: GetSharedItem) =>
        new GetSharePreview(collections, items),
    },
    {
      provide: RenderShareCard,
      inject: [GetSharePreview, SHARE_CARD_RENDERER],
      useFactory: (previews: GetSharePreview, renderer: ShareCardRenderer) =>
        new RenderShareCard(previews, renderer),
    },
  ],
})
export class ShowcaseModule {}
