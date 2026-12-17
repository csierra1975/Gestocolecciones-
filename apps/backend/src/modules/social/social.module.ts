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
  ID_GENERATOR,
  type IdGenerator,
} from '../../shared-kernel/application/ports/id-generator.js';
import {
  RATE_LIMITER,
  type RateLimiter,
} from '../../shared-kernel/application/ports/rate-limiter.js';
import { CollectionsModule, FindPublicContent } from '../collections/index.js';
import { CheckUserRole, IdentityModule } from '../identity/index.js';
import { FindProfiles, ProfilesModule } from '../profiles/index.js';
import {
  FindComment,
  ListComments,
  PostComment,
  RemoveComment,
} from './application/comment-use-cases.js';
import {
  GetLikeCount,
  GetLikeStatus,
  LikeTarget,
  UnlikeTarget,
} from './application/like-use-cases.js';
import {
  COMMENT_REPOSITORY,
  type CommentRepository,
} from './application/ports/comment-repository.js';
import { LIKE_REPOSITORY, type LikeRepository } from './application/ports/like-repository.js';
import { RATING_REPOSITORY, type RatingRepository } from './application/ports/rating-repository.js';
import {
  CountRatingsGiven,
  GetMyRatings,
  GetRatings,
  RateTarget,
  UnrateTarget,
} from './application/rating-use-cases.js';
import {
  AUTHORS,
  MODERATORS,
  PUBLIC_TARGETS,
  type Authors,
  type Moderators,
  type PublicTargets,
} from './application/ports/social-sources.js';
import { DrizzleCommentRepository } from './infrastructure/persistence/drizzle-comment-repository.js';
import { DrizzleRatingRepository } from './infrastructure/persistence/drizzle-rating-repository.js';
import { DrizzleLikeRepository } from './infrastructure/persistence/drizzle-like-repository.js';
import {
  CollectionsPublicTargets,
  IdentityModerators,
  ProfilesAuthors,
} from './infrastructure/social-adapters.js';
import {
  CommentsController,
  LikesController,
  RatingsController,
} from './interface/social.controller.js';

/** Comentarios y me gusta sobre colecciones e ítems públicos (ADR 039). */
@Module({
  imports: [CollectionsModule, ProfilesModule, IdentityModule],
  controllers: [CommentsController, LikesController, RatingsController],
  exports: [FindComment, RemoveComment, CountRatingsGiven],
  providers: [
    {
      provide: COMMENT_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleCommentRepository(db),
    },
    {
      provide: LIKE_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleLikeRepository(db),
    },
    {
      provide: RATING_REPOSITORY,
      inject: [DRIZZLE],
      useFactory: (db: Database) => new DrizzleRatingRepository(db),
    },
    {
      provide: RateTarget,
      inject: [
        RATING_REPOSITORY,
        PUBLIC_TARGETS,
        BLOCK_CHECKER,
        RATE_LIMITER,
        CLOCK,
        DOMAIN_EVENT_PUBLISHER,
      ],
      useFactory: (
        ratings: RatingRepository,
        targets: PublicTargets,
        blocks: BlockChecker,
        limiter: RateLimiter,
        clock: Clock,
        events: DomainEventPublisher,
      ) => new RateTarget(ratings, targets, blocks, limiter, clock, events),
    },
    {
      provide: CountRatingsGiven,
      inject: [RATING_REPOSITORY],
      useFactory: (ratings: RatingRepository) => new CountRatingsGiven(ratings),
    },
    {
      provide: UnrateTarget,
      inject: [RATING_REPOSITORY],
      useFactory: (ratings: RatingRepository) => new UnrateTarget(ratings),
    },
    {
      provide: GetRatings,
      inject: [RATING_REPOSITORY, PUBLIC_TARGETS],
      useFactory: (ratings: RatingRepository, targets: PublicTargets) =>
        new GetRatings(ratings, targets),
    },
    {
      provide: GetMyRatings,
      inject: [RATING_REPOSITORY],
      useFactory: (ratings: RatingRepository) => new GetMyRatings(ratings),
    },
    {
      provide: PUBLIC_TARGETS,
      inject: [FindPublicContent],
      useFactory: (find: FindPublicContent) => new CollectionsPublicTargets(find),
    },
    {
      provide: AUTHORS,
      inject: [FindProfiles],
      useFactory: (find: FindProfiles) => new ProfilesAuthors(find),
    },
    {
      provide: PostComment,
      inject: [
        COMMENT_REPOSITORY,
        PUBLIC_TARGETS,
        AUTHORS,
        BLOCK_CHECKER,
        RATE_LIMITER,
        ID_GENERATOR,
        CLOCK,
        DOMAIN_EVENT_PUBLISHER,
      ],
      useFactory: (
        comments: CommentRepository,
        targets: PublicTargets,
        authors: Authors,
        blocks: BlockChecker,
        limiter: RateLimiter,
        ids: IdGenerator,
        clock: Clock,
        events: DomainEventPublisher,
      ) => new PostComment(comments, targets, authors, blocks, limiter, ids, clock, events),
    },
    {
      provide: ListComments,
      inject: [COMMENT_REPOSITORY, PUBLIC_TARGETS, AUTHORS],
      useFactory: (comments: CommentRepository, targets: PublicTargets, authors: Authors) =>
        new ListComments(comments, targets, authors),
    },
    {
      provide: MODERATORS,
      inject: [CheckUserRole],
      useFactory: (checkRole: CheckUserRole) => new IdentityModerators(checkRole),
    },
    {
      provide: RemoveComment,
      inject: [COMMENT_REPOSITORY, MODERATORS, CLOCK],
      useFactory: (comments: CommentRepository, moderators: Moderators, clock: Clock) =>
        new RemoveComment(comments, moderators, clock),
    },
    {
      provide: FindComment,
      inject: [COMMENT_REPOSITORY],
      useFactory: (comments: CommentRepository) => new FindComment(comments),
    },
    {
      provide: LikeTarget,
      inject: [LIKE_REPOSITORY, PUBLIC_TARGETS, BLOCK_CHECKER, RATE_LIMITER, CLOCK],
      useFactory: (
        likes: LikeRepository,
        targets: PublicTargets,
        blocks: BlockChecker,
        limiter: RateLimiter,
        clock: Clock,
      ) => new LikeTarget(likes, targets, blocks, limiter, clock),
    },
    {
      provide: UnlikeTarget,
      inject: [LIKE_REPOSITORY],
      useFactory: (likes: LikeRepository) => new UnlikeTarget(likes),
    },
    {
      provide: GetLikeCount,
      inject: [LIKE_REPOSITORY, PUBLIC_TARGETS],
      useFactory: (likes: LikeRepository, targets: PublicTargets) =>
        new GetLikeCount(likes, targets),
    },
    {
      provide: GetLikeStatus,
      inject: [LIKE_REPOSITORY],
      useFactory: (likes: LikeRepository) => new GetLikeStatus(likes),
    },
  ],
})
export class SocialModule {}
