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
  socialTargetKindSchema,
  type Comment as CommentDto,
  type CommentPage,
  type CreateCommentRequest,
  type LikeCount,
  type LikeStatus,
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
import type { TargetKind } from '../domain/comment.js';
import { decodeCommentCursor, encodeCommentCursor } from './comment-cursor.js';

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
    unwrapOrThrow(await this.removeComment.execute({ ...user, commentId }));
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
