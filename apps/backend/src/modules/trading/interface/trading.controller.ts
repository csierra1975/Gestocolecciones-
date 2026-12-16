import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Inject,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  acceptTradeRequestSchema,
  listTradesQuerySchema,
  proposeTradeRequestSchema,
  reviewTradeRequestSchema,
  tradeTransitionRequestSchema,
  type AcceptTradeRequest,
  type ProposeTradeRequest,
  type Reputation,
  type ReviewTradeRequest,
  type Trade as TradeDto,
  type TradePage,
  type TradeTransitionRequest,
} from '@gestocolecciones/contracts';
import {
  CurrentUser,
  Public,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { HandleParamPipe } from '../../../shared-kernel/interface/http/handle-param.pipe.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import {
  AcceptTrade,
  CancelTrade,
  ConfirmTrade,
  GetReputation,
  GetTrade,
  ListTrades,
  ProposeTrade,
  RejectTrade,
  ReviewTrade,
  type TradeView,
} from '../application/trading-use-cases.js';
import { decodeCursor, encodeCursor } from './trading-cursor.js';

const tradeIdPipe = new UuidParamPipe('trade_not_found');
const listPipe = new ZodValidationPipe(listTradesQuerySchema);
const proposePipe = new ZodValidationPipe(proposeTradeRequestSchema);
const acceptPipe = new ZodValidationPipe(acceptTradeRequestSchema);
const reviewPipe = new ZodValidationPipe(reviewTradeRequestSchema);
const transitionPipe = new ZodValidationPipe(tradeTransitionRequestSchema);

const toDto = ({ trade, other, review }: TradeView, userId: string): TradeDto => {
  const p = trade.toProps();
  const mine = p.proposerId === userId;
  return {
    id: p.id,
    status: p.status,
    role: mine ? 'proposer' : 'receiver',
    with: { handle: other.handle, displayName: other.displayName },
    offered: { itemId: p.offeredItemId, title: p.offeredTitle },
    requested: { itemId: p.requestedItemId, title: p.requestedTitle },
    message: p.message,
    confirmedByMe: mine ? p.proposerConfirmed : p.receiverConfirmed,
    confirmedByThem: mine ? p.receiverConfirmed : p.proposerConfirmed,
    version: p.version,
    review: review ? { rating: review.toProps().rating, comment: review.toProps().comment } : null,
    canReview: p.status === 'completed' && !review,
    actions: [...trade.actionsFor(userId)],
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
  };
};

/** Intercambios de ítems por ítems. Todo es de la persona autenticada. */
@Controller('me/trades')
export class TradingController {
  constructor(
    @Inject(ProposeTrade) private readonly propose: ProposeTrade,
    @Inject(AcceptTrade) private readonly accept: AcceptTrade,
    @Inject(RejectTrade) private readonly reject: RejectTrade,
    @Inject(CancelTrade) private readonly cancel: CancelTrade,
    @Inject(ConfirmTrade) private readonly confirm: ConfirmTrade,
    @Inject(GetTrade) private readonly getTrade: GetTrade,
    @Inject(ListTrades) private readonly listTrades: ListTrades,
    @Inject(ReviewTrade) private readonly review: ReviewTrade,
  ) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(listPipe) query: ReturnType<typeof listTradesQuerySchema.parse>,
  ): Promise<TradePage> {
    const page = await this.listTrades.execute({
      userId: user.userId,
      status: query.status,
      limit: query.limit,
      ...(query.cursor ? { after: decodeCursor(query.cursor) } : {}),
    });
    return {
      items: page.views.map((view) => toDto(view, user.userId)),
      nextCursor: page.next ? encodeCursor(page.next) : null,
    };
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async open(
    @CurrentUser() user: AuthenticatedUser,
    @Body(proposePipe) body: ProposeTradeRequest,
  ): Promise<TradeDto> {
    const view = unwrapOrThrow(await this.propose.execute({ userId: user.userId, ...body }));
    return toDto(view, user.userId);
  }

  @Get(':id')
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', tradeIdPipe) id: string,
  ): Promise<TradeDto> {
    const view = unwrapOrThrow(await this.getTrade.execute({ userId: user.userId, tradeId: id }));
    return toDto(view, user.userId);
  }

  @Post(':id/accept')
  @HttpCode(HttpStatus.OK)
  async accepts(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', tradeIdPipe) id: string,
    @Body(acceptPipe) body: AcceptTradeRequest,
  ): Promise<TradeDto> {
    const view = unwrapOrThrow(
      await this.accept.execute({
        userId: user.userId,
        tradeId: id,
        targetCollectionId: body.targetCollectionId,
        expectedVersion: body.expectedVersion,
      }),
    );
    return toDto(view, user.userId);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  async rejects(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', tradeIdPipe) id: string,
    @Body(transitionPipe) body: TradeTransitionRequest,
  ): Promise<TradeDto> {
    const view = unwrapOrThrow(
      await this.reject.execute({ userId: user.userId, tradeId: id, ...body }),
    );
    return toDto(view, user.userId);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  async cancels(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', tradeIdPipe) id: string,
    @Body(transitionPipe) body: TradeTransitionRequest,
  ): Promise<TradeDto> {
    const view = unwrapOrThrow(
      await this.cancel.execute({ userId: user.userId, tradeId: id, ...body }),
    );
    return toDto(view, user.userId);
  }

  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  async confirms(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', tradeIdPipe) id: string,
    @Body(transitionPipe) body: TradeTransitionRequest,
  ): Promise<TradeDto> {
    const view = unwrapOrThrow(
      await this.confirm.execute({ userId: user.userId, tradeId: id, ...body }),
    );
    return toDto(view, user.userId);
  }

  @Post(':id/review')
  @HttpCode(HttpStatus.CREATED)
  async reviews(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', tradeIdPipe) id: string,
    @Body(reviewPipe) body: ReviewTradeRequest,
  ): Promise<TradeDto> {
    const view = unwrapOrThrow(
      await this.review.execute({ userId: user.userId, tradeId: id, ...body }),
    );
    return toDto(view, user.userId);
  }
}

/** Reputación pública de una persona como intercambiadora. */
@Controller('profiles')
export class ReputationController {
  constructor(@Inject(GetReputation) private readonly reputation: GetReputation) {}

  @Public()
  @Get(':handle/reputation')
  async get(@Param('handle', new HandleParamPipe()) handle: string): Promise<Reputation> {
    const view = unwrapOrThrow(await this.reputation.execute({ handle }));
    return {
      handle: view.handle,
      level: view.level,
      completedTrades: view.completedTrades,
      reviewCount: view.reviewCount,
      averageRating: view.averageRating,
      memberSince: view.memberSince.toISOString(),
    };
  }
}
