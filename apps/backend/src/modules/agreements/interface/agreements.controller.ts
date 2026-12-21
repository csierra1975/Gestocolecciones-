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
  agreementTransitionRequestSchema,
  listAgreementsQuerySchema,
  proposeAgreementRequestSchema,
  type Agreement as AgreementDto,
  type AgreementPage,
  type AgreementTransitionRequest,
} from '@gestocolecciones/contracts';
import type * as z from 'zod';
import {
  CurrentUser,
  type AuthenticatedUser,
} from '../../../shared-kernel/interface/http/auth-context.js';
import { unwrapOrThrow } from '../../../shared-kernel/interface/http/domain-exception.js';
import { UuidParamPipe } from '../../../shared-kernel/interface/http/uuid-param.pipe.js';
import { ZodValidationPipe } from '../../../shared-kernel/interface/http/zod-validation.pipe.js';
import type { Money } from '../../../shared-kernel/domain/money.js';
import {
  AcceptAgreement,
  CancelAgreement,
  ConfirmAgreement,
  GetAgreement,
  ListAgreements,
  ProposeAgreement,
  RejectAgreement,
  type AgreementView,
} from '../application/agreement-use-cases.js';
import type { PersonRef } from '../application/ports/parties.js';
import { decodeCursor, encodeCursor } from './agreements-cursor.js';

const idPipe = new UuidParamPipe('agreement_not_found');
const listPipe = new ZodValidationPipe(listAgreementsQuerySchema);
const proposePipe = new ZodValidationPipe(proposeAgreementRequestSchema);
const transitionPipe = new ZodValidationPipe(agreementTransitionRequestSchema);

const money = (value: Money | null) =>
  value ? { amountMinor: value.amountMinor, currency: value.currency } : null;
const person = (p: PersonRef) => ({ handle: p.handle, displayName: p.displayName });

const toDto = (
  { agreement, proposer, counterparty }: AgreementView,
  userId: string,
): AgreementDto => {
  const p = agreement.toProps();
  const mine = p.proposerId === userId;
  return {
    id: p.id,
    kind: p.kind,
    status: p.status,
    role: mine ? 'proposer' : 'counterparty',
    proposer: person(proposer),
    counterparty: person(counterparty),
    proposerItems: p.proposerItems.map((i) => ({ ...i })),
    counterpartyItems: p.counterpartyItems.map((i) => ({ ...i })),
    price: money(p.price),
    pricePaidBy: p.pricePaidBy,
    delivery: p.delivery,
    shippingCost: money(p.shippingCost),
    shippingPaidBy: p.shippingPaidBy,
    shippingDetails: p.shippingDetails,
    terms: p.terms,
    confirmedByMe: mine ? p.proposerConfirmed : p.counterpartyConfirmed,
    confirmedByThem: mine ? p.counterpartyConfirmed : p.proposerConfirmed,
    version: p.version,
    actions: [...agreement.actionsFor(userId)],
    createdAt: p.createdAt.toISOString(),
    acceptedAt: p.acceptedAt?.toISOString() ?? null,
    fulfilledAt: p.fulfilledAt?.toISOString() ?? null,
    updatedAt: p.updatedAt.toISOString(),
  };
};

/** Acuerdos de compraventa o intercambio (ADR 074). Todo es de la persona autenticada. */
@Controller('me/agreements')
export class AgreementsController {
  constructor(
    @Inject(ProposeAgreement) private readonly propose: ProposeAgreement,
    @Inject(AcceptAgreement) private readonly accept: AcceptAgreement,
    @Inject(RejectAgreement) private readonly reject: RejectAgreement,
    @Inject(CancelAgreement) private readonly cancel: CancelAgreement,
    @Inject(ConfirmAgreement) private readonly confirm: ConfirmAgreement,
    @Inject(GetAgreement) private readonly getAgreement: GetAgreement,
    @Inject(ListAgreements) private readonly listAgreements: ListAgreements,
  ) {}

  @Get()
  async list(
    @CurrentUser() user: AuthenticatedUser,
    @Query(listPipe) query: z.output<typeof listAgreementsQuerySchema>,
  ): Promise<AgreementPage> {
    const page = await this.listAgreements.execute({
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
    @Body(proposePipe) body: z.output<typeof proposeAgreementRequestSchema>,
  ): Promise<AgreementDto> {
    const view = unwrapOrThrow(await this.propose.execute({ userId: user.userId, ...body }));
    return toDto(view, user.userId);
  }

  @Get(':id')
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', idPipe) id: string,
  ): Promise<AgreementDto> {
    const view = unwrapOrThrow(
      await this.getAgreement.execute({ userId: user.userId, agreementId: id }),
    );
    return toDto(view, user.userId);
  }

  @Post(':id/accept')
  @HttpCode(HttpStatus.OK)
  async accepts(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', idPipe) id: string,
    @Body(transitionPipe) body: AgreementTransitionRequest,
  ): Promise<AgreementDto> {
    const view = unwrapOrThrow(
      await this.accept.execute({ userId: user.userId, agreementId: id, ...body }),
    );
    return toDto(view, user.userId);
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  async rejects(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', idPipe) id: string,
    @Body(transitionPipe) body: AgreementTransitionRequest,
  ): Promise<AgreementDto> {
    const view = unwrapOrThrow(
      await this.reject.execute({ userId: user.userId, agreementId: id, ...body }),
    );
    return toDto(view, user.userId);
  }

  @Post(':id/cancel')
  @HttpCode(HttpStatus.OK)
  async cancels(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', idPipe) id: string,
    @Body(transitionPipe) body: AgreementTransitionRequest,
  ): Promise<AgreementDto> {
    const view = unwrapOrThrow(
      await this.cancel.execute({ userId: user.userId, agreementId: id, ...body }),
    );
    return toDto(view, user.userId);
  }

  @Post(':id/confirm')
  @HttpCode(HttpStatus.OK)
  async confirms(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', idPipe) id: string,
    @Body(transitionPipe) body: AgreementTransitionRequest,
  ): Promise<AgreementDto> {
    const view = unwrapOrThrow(
      await this.confirm.execute({ userId: user.userId, agreementId: id, ...body }),
    );
    return toDto(view, user.userId);
  }
}
