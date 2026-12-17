import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import {
  createCommentRequestSchema,
  listCommentsQuerySchema,
  rateRequestSchema,
  socialTargetKindSchema,
  unrateQuerySchema,
  type Comment as CommentDto,
  type CommentPage,
  type CreateCommentRequest,
  type LikeCount,
  type LikeStatus,
  type MyRatings,
  type RateRequest,
  type RatingSummary,
} from '@gestocolecciones/contracts';
import { NotFoundError } from '../../../shared-kernel/domain/domain-error.js';
import {
  CurrentUser,
  Public,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import {
  DomainException,
  unwrapOrThrow,
} from '../../../shared-kernel/interface/http/domain-exception.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import {
  ListComments,
  PostComment,
  RemoveComment,
  type CommentView,
  type CommentViewPage,
} from '../application/comment-use-cases.js';
import {
  GetLikeCount,
  GetLikeStatus,
  LikeTarget,
  UnlikeTarget,
} from '../application/like-use-cases.js';
import {
  GetMyRatings,
  GetRatings,
  RateTarget,
  UnrateTarget,
} from '../application/rating-use-cases.js';
import type { TargetKind } from '../domain/comment.js';
import { isRatingDimension } from '../domain/rating.js';
import { decodeCommentCursor, encodeCommentCursor } from './comment-cursor.js';
import { RateLimit } from '../../../shared-kernel/interface/http/rate-limit.js';

type ListQuery = ReturnType<typeof listCommentsQuerySchema.parse>;
const listQueryPipe = new ZodValidationPipe(listCommentsQuerySchema);
const bodyPipe = new ZodValidationPipe(createCommentRequestSchema);
const targetIdPipe = new UuidParamPipe('target_not_found');

/** Un tipo de destino desconocido es un destino que no existe. */
function parseKind(raw: string): TargetKind {
  const kind = socialTargetKindSchema.safeParse(raw);
  if (!kind.success) {
    throw new DomainException(new NotFoundError('target_not_found'));
  }
  return kind.data;
}

/** Comentarios sobre colecciones e ítems públicos. */
@Controller('social')
export class CommentsController {
  constructor(
    @Inject(PostComment) private readonly postComment: PostComment,
    @Inject(ListComments) private readonly listComments: ListComments,
    @Inject(RemoveComment) private readonly removeComment: RemoveComment,
  ) {}

  @Public()
  @Get(':kind/:targetId/comments')
  async list(
    @Param('kind') kind: string,
    @Param('targetId', targetIdPipe) targetId: string,
    @Query(listQueryPipe) query: ListQuery,
  ): Promise<CommentPage> {
    const page = unwrapOrThrow(
      await this.listComments.execute({
        kind: parseKind(kind),
        targetId,
        limit: query.limit,
        ...(query.cursor ? { after: decodeCommentCursor(query.cursor) } : {}),
      }),
    );
    return toPageDto(page);
  }

  @Post(':kind/:targetId/comments')
  @HttpCode(HttpStatus.CREATED)
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('kind') kind: string,
    @Param('targetId', targetIdPipe) targetId: string,
    @Body(bodyPipe) body: CreateCommentRequest,
  ): Promise<CommentDto> {
    return toCommentDto(
      unwrapOrThrow(
        await this.postComment.execute({
          userId: user.userId,
          kind: parseKind(kind),
          targetId,
          body: body.body,
        }),
      ),
    );
  }

  @Delete('comments/:commentId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('commentId', new UuidParamPipe('comment_not_found')) commentId: string,
  ): Promise<void> {
    unwrapOrThrow(await this.removeComment.execute({ userId: user.userId, commentId }));
  }
}

/** Me gusta sobre colecciones e ítems públicos. */
@Controller('social')
export class LikesController {
  constructor(
    @Inject(LikeTarget) private readonly like: LikeTarget,
    @Inject(UnlikeTarget) private readonly unlike: UnlikeTarget,
    @Inject(GetLikeCount) private readonly getCount: GetLikeCount,
    @Inject(GetLikeStatus) private readonly getStatus: GetLikeStatus,
  ) {}

  @Public()
  @Get(':kind/:targetId/likes')
  async count(
    @Param('kind') kind: string,
    @Param('targetId', targetIdPipe) targetId: string,
  ): Promise<LikeCount> {
    return unwrapOrThrow(await this.getCount.execute({ kind: parseKind(kind), targetId }));
  }

  @Get(':kind/:targetId/like')
  status(
    @CurrentUser() user: AuthenticatedUser,
    @Param('kind') kind: string,
    @Param('targetId', targetIdPipe) targetId: string,
  ): Promise<LikeStatus> {
    return this.getStatus.execute({ userId: user.userId, kind: parseKind(kind), targetId });
  }

  @Put(':kind/:targetId/like')
  @RateLimit({ name: 'like', by: 'user', limit: 120, windowSeconds: 60 })
  @HttpCode(HttpStatus.NO_CONTENT)
  async add(
    @CurrentUser() user: AuthenticatedUser,
    @Param('kind') kind: string,
    @Param('targetId', targetIdPipe) targetId: string,
  ): Promise<void> {
    unwrapOrThrow(
      await this.like.execute({ userId: user.userId, kind: parseKind(kind), targetId }),
    );
  }

  @Delete(':kind/:targetId/like')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('kind') kind: string,
    @Param('targetId', targetIdPipe) targetId: string,
  ): Promise<void> {
    await this.unlike.execute({ userId: user.userId, kind: parseKind(kind), targetId });
  }
}

/** Valoraciones por dimensión de colecciones e ítems públicos. */
@Controller('social')
export class RatingsController {
  constructor(
    @Inject(RateTarget) private readonly rate: RateTarget,
    @Inject(UnrateTarget) private readonly unrate: UnrateTarget,
    @Inject(GetRatings) private readonly getRatings: GetRatings,
    @Inject(GetMyRatings) private readonly getMine: GetMyRatings,
  ) {}

  @Public()
  @Get(':kind/:targetId/ratings')
  async summary(
    @Param('kind') kind: string,
    @Param('targetId', targetIdPipe) targetId: string,
  ): Promise<RatingSummary> {
    const dimensions = unwrapOrThrow(
      await this.getRatings.execute({ kind: parseKind(kind), targetId }),
    );
    return {
      dimensions: dimensions.flatMap((d) =>
        isRatingDimension(d.dimension) ? [{ ...d, dimension: d.dimension }] : [],
      ),
    };
  }

  @Get(':kind/:targetId/rating')
  async mine(
    @CurrentUser() user: AuthenticatedUser,
    @Param('kind') kind: string,
    @Param('targetId', targetIdPipe) targetId: string,
  ): Promise<MyRatings> {
    const ratings = await this.getMine.mine({
      userId: user.userId,
      kind: parseKind(kind),
      targetId,
    });
    return {
      ratings: ratings.flatMap((r) =>
        isRatingDimension(r.dimension) ? [{ ...r, dimension: r.dimension }] : [],
      ),
    };
  }

  @Put(':kind/:targetId/rating')
  @HttpCode(HttpStatus.NO_CONTENT)
  async put(
    @CurrentUser() user: AuthenticatedUser,
    @Param('kind') kind: string,
    @Param('targetId', targetIdPipe) targetId: string,
    @Body(new ZodValidationPipe(rateRequestSchema)) body: RateRequest,
  ): Promise<void> {
    unwrapOrThrow(
      await this.rate.execute({ userId: user.userId, kind: parseKind(kind), targetId, ...body }),
    );
  }

  @Delete(':kind/:targetId/rating')
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('kind') kind: string,
    @Param('targetId', targetIdPipe) targetId: string,
    @Query(new ZodValidationPipe(unrateQuerySchema)) query: { dimension: string },
  ): Promise<void> {
    unwrapOrThrow(
      await this.unrate.execute({
        userId: user.userId,
        kind: parseKind(kind),
        targetId,
        dimension: query.dimension,
      }),
    );
  }
}

function toPageDto(page: CommentViewPage): CommentPage {
  return {
    items: page.entries.map(toCommentDto),
    nextCursor: page.next ? encodeCommentCursor(page.next) : null,
  };
}

/** Campo a campo: el id de la autora no sale, solo su alias. */
function toCommentDto({ comment, author }: CommentView): CommentDto {
  const p = comment.toProps();
  return {
    id: p.id,
    author: { handle: author.handle, displayName: author.displayName },
    body: p.body,
    createdAt: p.createdAt.toISOString(),
  };
}
