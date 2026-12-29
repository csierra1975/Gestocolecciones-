import type { ReputationLevel } from '@gestocolecciones/contracts';
import type { Clock } from '../../../shared-kernel/application/ports/clock.js';
import type { DomainEventPublisher } from '../../../shared-kernel/application/ports/domain-event-publisher.js';
import type { IdGenerator } from '../../../shared-kernel/application/ports/id-generator.js';
import type { RateLimiter } from '../../../shared-kernel/application/ports/rate-limiter.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  TooManyRequestsError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { reputationLevel } from '../domain/reputation.js';
import { TradeReview } from '../domain/trade-review.js';
import { Trade, type TradeStatus } from '../domain/trade.js';
import type {
  Blocks,
  ConductRecord,
  CopiedItem,
  Directory,
  Inventory,
  PersonRef,
} from './ports/inventory.js';
import type { Cursor, TradeRepository } from './ports/trade-repository.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Las cuentas con un perfil más reciente que esto proponen menos intercambios al día (ADR 044). */
export const NEW_ACCOUNT_DAYS = 7;
export const NEW_ACCOUNT_PROPOSALS_PER_DAY = 3;
export const ESTABLISHED_PROPOSALS_PER_DAY = 20;

const tradeNotFound = () => new NotFoundError('trade_not_found');
const itemNotFound = () => new NotFoundError('item_not_found');

export interface TradeView {
  readonly trade: Trade;
  readonly other: PersonRef;
  /** La valoración que quien consulta ha hecho de la otra persona, si la hizo. */
  readonly review: TradeReview | null;
}

/** Lo que comparten todos los casos de uso: cargar el intercambio, a quien participa. */
abstract class TradeUseCase {
  constructor(
    protected readonly trades: TradeRepository,
    protected readonly directory: Directory,
  ) {}

  /** Un intercambio ajeno no existe para quien no participa: siempre 404. */
  protected async load(userId: string, tradeId: string): Promise<Result<Trade, NotFoundError>> {
    const trade = await this.trades.findById(tradeId);
    return trade?.involves(userId) ? ok(trade) : err(tradeNotFound());
  }

  protected async view(userId: string, trade: Trade): Promise<Result<TradeView, NotFoundError>> {
    const otherId = trade.proposerId === userId ? trade.receiverId : trade.proposerId;
    const [other] = await this.directory.find([otherId]);
    // Si la otra persona ya no tiene perfil el intercambio queda ilegible: se trata como inexistente.
    if (!other) return err(tradeNotFound());
    const [review = null] = await this.trades.reviewsBy(userId, [trade.id]);
    return ok({ trade, other, review });
  }

  /** Persiste una transición y publica sus eventos; si alguien se adelantó, conflicto. */
  protected async persist(
    current: Trade,
    next: Trade,
    events: DomainEventPublisher,
    expectedVersion: number | undefined,
  ): Promise<Result<Trade, ConflictError>> {
    if (expectedVersion !== undefined && expectedVersion !== current.version) {
      return err(new ConflictError('trade_version_conflict'));
    }
    if (!(await this.trades.update(next))) return err(new ConflictError('trade_version_conflict'));
    await events.publish(next.pullEvents());
    return ok(next);
  }
}

export interface ProposeTradeCommand {
  readonly userId: string;
  readonly offeredItemId: string;
  readonly requestedItemId: string;
  readonly targetCollectionId: string;
  readonly message?: string | undefined;
}

/** Propone cambiar un ítem propio por uno de otra persona. */
export class ProposeTrade extends TradeUseCase {
  constructor(
    trades: TradeRepository,
    directory: Directory,
    private readonly inventory: Inventory,
    private readonly blocks: Blocks,
    private readonly limiter: RateLimiter,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly events: DomainEventPublisher,
  ) {
    super(trades, directory);
  }

  async execute(
    command: ProposeTradeCommand,
  ): Promise<
    Result<
      TradeView,
      ValidationError | NotFoundError | ConflictError | ForbiddenError | TooManyRequestsError
    >
  > {
    const [proposer] = await this.directory.find([command.userId]);
    if (!proposer) return err(new ConflictError('profile_required'));

    const offered = await this.inventory.find(command.offeredItemId);
    if (offered?.ownerId !== command.userId) {
      return err(new ValidationError([{ path: 'offeredItemId', code: 'item_not_available' }]));
    }
    // Lo que se pide debe ser visible para cualquiera: no se revela nada de lo privado.
    const requested = await this.inventory.find(command.requestedItemId);
    if (!requested || requested.hidden || !requested.collectionPublic) return err(itemNotFound());
    if (requested.ownerId === command.userId) {
      return err(new ValidationError([{ path: 'requestedItemId', code: 'own_item' }]));
    }
    if (await this.blocks.areBlocked(command.userId, requested.ownerId)) {
      return err(new ForbiddenError('trade_not_allowed'));
    }
    const targetType = await this.inventory.collectionType(
      command.userId,
      command.targetCollectionId,
    );
    if (targetType !== requested.typeId) {
      return err(
        new ValidationError([{ path: 'targetCollectionId', code: 'collection_not_suitable' }]),
      );
    }
    if (await this.trades.hasOpenFor(offered.id, requested.id)) {
      return err(new ConflictError('trade_already_open'));
    }

    const now = this.clock.now();
    const isNew = now.getTime() - proposer.since.getTime() < NEW_ACCOUNT_DAYS * DAY_MS;
    const hit = await this.limiter.hit(
      `trades:${command.userId}`,
      isNew ? NEW_ACCOUNT_PROPOSALS_PER_DAY : ESTABLISHED_PROPOSALS_PER_DAY,
      DAY_MS,
    );
    if (!hit.allowed) {
      return err(new TooManyRequestsError(Math.max(1, Math.ceil(hit.retryAfterMs / 1000))));
    }

    const trade = Trade.propose({
      id: this.ids.next(),
      proposerId: command.userId,
      receiverId: requested.ownerId,
      offeredItemId: offered.id,
      requestedItemId: requested.id,
      offeredTitle: offered.title,
      requestedTitle: requested.title,
      proposerCollectionId: command.targetCollectionId,
      message: command.message,
      now,
    });
    if (!trade.ok) return trade;
    await this.trades.insert(trade.value);
    await this.events.publish(trade.value.pullEvents());
    return this.view(command.userId, trade.value);
  }
}

interface TransitionCommand {
  readonly userId: string;
  readonly tradeId: string;
  readonly expectedVersion?: number | undefined;
}

type TransitionError = NotFoundError | ConflictError | ForbiddenError | ValidationError;

export interface AcceptTradeCommand extends TransitionCommand {
  readonly targetCollectionId: string;
}

/** Quien recibe la propuesta la acepta y dice dónde guardará lo que reciba. */
export class AcceptTrade extends TradeUseCase {
  constructor(
    trades: TradeRepository,
    directory: Directory,
    private readonly inventory: Inventory,
    private readonly blocks: Blocks,
    private readonly clock: Clock,
    private readonly events: DomainEventPublisher,
  ) {
    super(trades, directory);
  }

  async execute(command: AcceptTradeCommand): Promise<Result<TradeView, TransitionError>> {
    const loaded = await this.load(command.userId, command.tradeId);
    if (!loaded.ok) return loaded;
    const trade = loaded.value;
    const next = trade.accept(command.userId, command.targetCollectionId, this.clock.now());
    if (!next.ok) return next;

    const props = trade.toProps();
    if (await this.blocks.areBlocked(props.proposerId, props.receiverId)) {
      return err(new ForbiddenError('trade_not_allowed'));
    }
    const [offered, requested] = await Promise.all([
      this.inventory.find(props.offeredItemId),
      this.inventory.find(props.requestedItemId),
    ]);
    if (offered?.ownerId !== props.proposerId || requested?.ownerId !== props.receiverId) {
      return err(new ConflictError('trade_item_unavailable'));
    }
    const targetType = await this.inventory.collectionType(
      command.userId,
      command.targetCollectionId,
    );
    if (targetType !== offered.typeId) {
      return err(
        new ValidationError([{ path: 'targetCollectionId', code: 'collection_not_suitable' }]),
      );
    }
    const saved = await this.persist(trade, next.value, this.events, command.expectedVersion);
    return saved.ok ? this.view(command.userId, saved.value) : saved;
  }
}

/** Transiciones que solo cambian el estado: rechazar, cancelar. */
class SimpleTransition extends TradeUseCase {
  constructor(
    trades: TradeRepository,
    directory: Directory,
    private readonly transition: (
      trade: Trade,
      userId: string,
      now: Date,
    ) => ReturnType<Trade['reject']>,
    private readonly clock: Clock,
    private readonly events: DomainEventPublisher,
  ) {
    super(trades, directory);
  }

  async execute(command: TransitionCommand): Promise<Result<TradeView, TransitionError>> {
    const loaded = await this.load(command.userId, command.tradeId);
    if (!loaded.ok) return loaded;
    const next = this.transition(loaded.value, command.userId, this.clock.now());
    if (!next.ok) return next;
    const saved = await this.persist(
      loaded.value,
      next.value,
      this.events,
      command.expectedVersion,
    );
    return saved.ok ? this.view(command.userId, saved.value) : saved;
  }
}

/** Quien recibe la propuesta la rechaza. */
export class RejectTrade extends SimpleTransition {
  constructor(
    trades: TradeRepository,
    directory: Directory,
    clock: Clock,
    events: DomainEventPublisher,
  ) {
    super(trades, directory, (trade, userId, now) => trade.reject(userId, now), clock, events);
  }
}

/** Quien propone retira la propuesta; ya aceptada, cualquiera de las dos partes cancela. */
export class CancelTrade extends SimpleTransition {
  constructor(
    trades: TradeRepository,
    directory: Directory,
    clock: Clock,
    events: DomainEventPublisher,
  ) {
    super(trades, directory, (trade, userId, now) => trade.cancel(userId, now), clock, events);
  }
}

/**
 * Cada parte confirma que el intercambio es real. Cuando confirma la segunda, el intercambio
 * se completa: cada persona recibe una copia del ítem de la otra y los originales pasan a
 * vendidos (ADR 044).
 */
export class ConfirmTrade extends TradeUseCase {
  constructor(
    trades: TradeRepository,
    directory: Directory,
    private readonly inventory: Inventory,
    private readonly clock: Clock,
    private readonly events: DomainEventPublisher,
  ) {
    super(trades, directory);
  }

  async execute(command: TransitionCommand): Promise<Result<TradeView, TransitionError>> {
    const loaded = await this.load(command.userId, command.tradeId);
    if (!loaded.ok) return loaded;
    const trade = loaded.value;
    const next = trade.confirm(command.userId, this.clock.now());
    if (!next.ok) return next;
    if (command.expectedVersion !== undefined && command.expectedVersion !== trade.version) {
      return err(new ConflictError('trade_version_conflict'));
    }

    if (next.value.status === 'completed') {
      const swapped = await this.swap(trade);
      if (!swapped.ok) return swapped;
      let stored: boolean;
      try {
        stored = await this.trades.update(next.value);
      } catch (error) {
        return this.abort(trade, swapped.value, error);
      }
      if (!stored) {
        // Alguien se adelantó (p. ej. canceló a la vez): se borran las copias y los originales
        // vuelven a estar en propiedad.
        await this.revert(trade, swapped.value);
        return err(new ConflictError('trade_version_conflict'));
      }
      // El intercambio ya consta como completado: un fallo al publicar no debe deshacerlo.
      await this.events.publish(next.value.pullEvents());
      return this.view(command.userId, next.value);
    }
    const saved = await this.persist(trade, next.value, this.events, undefined);
    return saved.ok ? this.view(command.userId, saved.value) : saved;
  }

  /** Copia en los dos sentidos y entrega los originales; si algo falla, deshace lo hecho. */
  private async swap(
    trade: Trade,
  ): Promise<Result<SwapDone, ConflictError | NotFoundError | ValidationError>> {
    const p = trade.toProps();
    const [offered, requested] = await Promise.all([
      this.inventory.find(p.offeredItemId),
      this.inventory.find(p.requestedItemId),
    ]);
    if (offered?.ownerId !== p.proposerId || requested?.ownerId !== p.receiverId) {
      return err(new ConflictError('trade_item_unavailable'));
    }
    if (!p.receiverCollectionId) return err(new ConflictError('trade_item_unavailable'));

    const done: { copies: CopiedItem[]; released: ReleasedItem[] } = { copies: [], released: [] };
    try {
      const toReceiver = await this.inventory.copy(
        p.offeredItemId,
        p.receiverId,
        p.receiverCollectionId,
      );
      if (!toReceiver.ok) return toReceiver;
      done.copies.push(toReceiver.value);
      const toProposer = await this.inventory.copy(
        p.requestedItemId,
        p.proposerId,
        p.proposerCollectionId,
      );
      if (!toProposer.ok) {
        await this.revert(trade, done);
        return toProposer;
      }
      done.copies.push(toProposer.value);

      // Cada entrega usa el bloqueo optimista del ítem: un mismo ítem no se entrega dos veces.
      for (const [itemId, ownerId] of [
        [p.offeredItemId, p.proposerId],
        [p.requestedItemId, p.receiverId],
      ] as const) {
        const released = await this.inventory.release(itemId, ownerId);
        if (!released.ok) {
          // Lo ya entregado vuelve a estar en propiedad: no queda nada a medias.
          await this.revert(trade, done);
          return err(new ConflictError('trade_item_unavailable'));
        }
        done.released.push({ itemId, ownerId });
      }
    } catch (error) {
      return this.abort(trade, done, error);
    }
    return ok(done);
  }

  /** Deshace lo hecho tras un fallo inesperado y relanza el error original. */
  private async abort(trade: Trade, done: SwapDone, error: unknown): Promise<never> {
    await this.revert(trade, done, error);
    throw error;
  }

  /**
   * Intenta deshacer todos los pasos, aunque alguno falle. Si queda algo sin deshacer lanza
   * un error con el id del intercambio, la causa original y los fallos al deshacer.
   */
  private async revert(trade: Trade, done: SwapDone, cause?: unknown): Promise<void> {
    const steps = [
      ...done.released.map((item) => () => this.inventory.restore(item.itemId, item.ownerId)),
      ...done.copies.map((copy) => () => this.inventory.discard(copy)),
    ];
    const failures: unknown[] = [];
    for (const step of steps) {
      try {
        await step();
      } catch (failure) {
        failures.push(failure);
      }
    }
    if (failures.length > 0) {
      throw new AggregateError(
        cause === undefined ? failures : [cause, ...failures],
        `El intercambio ${trade.toProps().id} no se ha podido deshacer del todo`,
      );
    }
  }
}

interface ReleasedItem {
  readonly itemId: string;
  readonly ownerId: string;
}

/** Lo que hizo un intercambio al completarse, para deshacerlo si no llega a guardarse. */
interface SwapDone {
  readonly copies: readonly CopiedItem[];
  readonly released: readonly ReleasedItem[];
}

/** Un intercambio propio. */
export class GetTrade extends TradeUseCase {
  async execute(query: {
    userId: string;
    tradeId: string;
  }): Promise<Result<TradeView, NotFoundError>> {
    const loaded = await this.load(query.userId, query.tradeId);
    return loaded.ok ? this.view(query.userId, loaded.value) : loaded;
  }
}

export interface ListTradesQuery {
  readonly userId: string;
  readonly status?: TradeStatus | undefined;
  readonly limit: number;
  readonly after?: Cursor;
}

/** Mis intercambios, del más reciente al más antiguo. */
export class ListTrades {
  constructor(
    private readonly trades: TradeRepository,
    private readonly directory: Directory,
  ) {}

  async execute(query: ListTradesQuery): Promise<{ views: TradeView[]; next: Cursor | null }> {
    const page = await this.trades.page(
      query.userId,
      { status: query.status },
      query.limit,
      query.after,
    );
    const otherIds = [
      ...new Set(
        page.items.map((t) => (t.proposerId === query.userId ? t.receiverId : t.proposerId)),
      ),
    ];
    const people = new Map((await this.directory.find(otherIds)).map((p) => [p.userId, p]));
    const reviews = new Map(
      (
        await this.trades.reviewsBy(
          query.userId,
          page.items.map((t) => t.id),
        )
      ).map((r) => [r.tradeId, r]),
    );
    const views: TradeView[] = [];
    for (const trade of page.items) {
      const other = people.get(
        trade.proposerId === query.userId ? trade.receiverId : trade.proposerId,
      );
      if (other) views.push({ trade, other, review: reviews.get(trade.id) ?? null });
    }
    return { views, next: page.next };
  }
}

export interface ReviewTradeCommand {
  readonly userId: string;
  readonly tradeId: string;
  readonly rating: number;
  readonly comment?: string | undefined;
}

/** Tras completarse, cada parte valora una sola vez a la otra: es la base de la reputación. */
export class ReviewTrade extends TradeUseCase {
  constructor(
    trades: TradeRepository,
    directory: Directory,
    private readonly clock: Clock,
  ) {
    super(trades, directory);
  }

  async execute(
    command: ReviewTradeCommand,
  ): Promise<Result<TradeView, NotFoundError | ConflictError | ValidationError>> {
    const loaded = await this.load(command.userId, command.tradeId);
    if (!loaded.ok) return loaded;
    const trade = loaded.value;
    if (trade.status !== 'completed') return err(new ConflictError('trade_not_completed'));
    const review = TradeReview.create({
      tradeId: trade.id,
      reviewerId: command.userId,
      revieweeId: trade.proposerId === command.userId ? trade.receiverId : trade.proposerId,
      rating: command.rating,
      rawComment: command.comment,
      now: this.clock.now(),
    });
    if (!review.ok) return review;
    if (!(await this.trades.insertReview(review.value))) {
      return err(new ConflictError('review_already_sent'));
    }
    return this.view(command.userId, trade);
  }
}

export interface ReputationView {
  readonly handle: string;
  readonly level: ReputationLevel;
  readonly completedTrades: number;
  readonly reviewCount: number;
  readonly averageRating: number | null;
  readonly memberSince: Date;
}

/**
 * Lo público de cómo intercambia una persona (ADR 058): un nivel compuesto y su desglose. Las
 * denuncias confirmadas cuentan para el nivel, pero no se publican.
 */
export class GetReputation {
  constructor(
    private readonly trades: TradeRepository,
    private readonly directory: Directory,
    private readonly conduct: ConductRecord,
    private readonly clock: Clock,
  ) {}

  async execute(query: { handle: string }): Promise<Result<ReputationView, NotFoundError>> {
    const person = await this.directory.findByHandle(query.handle);
    if (!person) return err(new NotFoundError('profile_not_found'));
    const [summary, confirmedReports] = await Promise.all([
      this.trades.reputationOf(person.userId),
      this.conduct.confirmedReportsAgainst(person.userId),
    ]);
    const level = reputationLevel(
      { ...summary, memberSince: person.since, confirmedReports },
      this.clock.now(),
    );
    return ok({
      handle: person.handle,
      level,
      memberSince: person.since,
      completedTrades: summary.completedTrades,
      reviewCount: summary.reviewCount,
      averageRating:
        summary.reviewCount > 0
          ? Math.round((summary.ratingSum / summary.reviewCount) * 10) / 10
          : null,
    });
  }
}

/** Cuántos intercambios ha completado una persona. Lo usa achievements. */
export class CountCompletedTrades {
  constructor(private readonly trades: TradeRepository) {}

  async execute(query: { userId: string }): Promise<number> {
    return (await this.trades.reputationOf(query.userId)).completedTrades;
  }
}
