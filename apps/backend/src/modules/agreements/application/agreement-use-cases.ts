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
import {
  Agreement,
  type AgreementItem,
  type AgreementKind,
  type AgreementParty,
  type AgreementStatus,
  type DeliveryMethod,
  type MoneyInput,
} from '../domain/agreement.js';
import type { AgreementRepository, Cursor } from './ports/agreement-repository.js';
import type { Blocks, Directory, Inventory, PersonRef } from './ports/parties.js';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Igual que los intercambios (ADR 044): las cuentas nuevas proponen menos al día. */
export const NEW_ACCOUNT_DAYS = 7;
export const NEW_ACCOUNT_PROPOSALS_PER_DAY = 3;
export const ESTABLISHED_PROPOSALS_PER_DAY = 20;

const agreementNotFound = () => new NotFoundError('agreement_not_found');
const versionConflict = () => new ConflictError('agreement_version_conflict');

export interface AgreementView {
  readonly agreement: Agreement;
  readonly proposer: PersonRef;
  readonly counterparty: PersonRef;
}

/** Lo que comparten los casos de uso: cargar el acuerdo, solo a quien participa. */
abstract class AgreementUseCase {
  constructor(
    protected readonly agreements: AgreementRepository,
    protected readonly directory: Directory,
  ) {}

  /** Un acuerdo ajeno no existe para quien no participa: siempre 404. */
  protected async load(
    userId: string,
    agreementId: string,
  ): Promise<Result<Agreement, NotFoundError>> {
    const agreement = await this.agreements.findById(agreementId);
    return agreement?.involves(userId) ? ok(agreement) : err(agreementNotFound());
  }

  protected async view(agreement: Agreement): Promise<Result<AgreementView, NotFoundError>> {
    const people = await this.directory.find([agreement.proposerId, agreement.counterpartyId]);
    const proposer = people.find((p) => p.userId === agreement.proposerId);
    const counterparty = people.find((p) => p.userId === agreement.counterpartyId);
    // Si alguien ya no tiene perfil el acuerdo queda ilegible: se trata como inexistente.
    if (!proposer || !counterparty) return err(agreementNotFound());
    return ok({ agreement, proposer, counterparty });
  }

  /** Persiste una transición con bloqueo optimista; si alguien se adelantó, conflicto. */
  protected async persist(
    current: Agreement,
    next: Agreement,
    expectedVersion: number | undefined,
  ): Promise<Result<Agreement, ConflictError>> {
    if (expectedVersion !== undefined && expectedVersion !== current.version) {
      return err(versionConflict());
    }
    if (!(await this.agreements.update(next))) return err(versionConflict());
    return ok(next);
  }
}

export interface ProposeAgreementCommand {
  readonly userId: string;
  readonly kind: AgreementKind;
  readonly counterpartyHandle: string;
  readonly givenItemIds: readonly string[];
  readonly receivedItemIds: readonly string[];
  readonly price?: MoneyInput | undefined;
  readonly pricePaidBy?: AgreementParty | undefined;
  readonly delivery: DeliveryMethod;
  readonly shippingCost?: MoneyInput | undefined;
  readonly shippingPaidBy?: AgreementParty | undefined;
  readonly shippingDetails?: string | undefined;
  readonly terms?: string | undefined;
}

type ProposeError =
  ValidationError | NotFoundError | ConflictError | ForbiddenError | TooManyRequestsError;

/**
 * Registra un acuerdo con otra persona y reserva en el acto los ítems que entrega quien lo
 * propone (ADR 072). Los de la otra parte se reservan cuando acepta.
 */
export class ProposeAgreement extends AgreementUseCase {
  constructor(
    agreements: AgreementRepository,
    directory: Directory,
    private readonly inventory: Inventory,
    private readonly blocks: Blocks,
    private readonly limiter: RateLimiter,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly events: DomainEventPublisher,
  ) {
    super(agreements, directory);
  }

  async execute(command: ProposeAgreementCommand): Promise<Result<AgreementView, ProposeError>> {
    const [proposer] = await this.directory.find([command.userId]);
    if (!proposer) return err(new ConflictError('profile_required'));
    const counterparty = await this.directory.findByHandle(command.counterpartyHandle);
    if (!counterparty) return err(new NotFoundError('profile_not_found'));
    if (counterparty.userId === command.userId) {
      return err(new ValidationError([{ path: 'counterpartyHandle', code: 'self_agreement' }]));
    }
    if (await this.blocks.areBlocked(command.userId, counterparty.userId)) {
      return err(new ForbiddenError('agreement_not_allowed'));
    }

    const given = await this.findItems(command.givenItemIds);
    if (given.some((item) => item?.ownerId !== command.userId)) {
      return err(new ValidationError([{ path: 'givenItemIds', code: 'item_not_available' }]));
    }
    // Lo que se recibe debe ser visible para cualquiera: no se revela nada de lo privado.
    const received = await this.findItems(command.receivedItemIds);
    if (
      received.some(
        (item) => item?.ownerId !== counterparty.userId || item.hidden || !item.collectionPublic,
      )
    ) {
      return err(new NotFoundError('item_not_found'));
    }

    const now = this.clock.now();
    const isNew = now.getTime() - proposer.since.getTime() < NEW_ACCOUNT_DAYS * DAY_MS;
    const hit = await this.limiter.hit(
      `agreements:${command.userId}`,
      isNew ? NEW_ACCOUNT_PROPOSALS_PER_DAY : ESTABLISHED_PROPOSALS_PER_DAY,
      DAY_MS,
    );
    if (!hit.allowed) {
      return err(new TooManyRequestsError(Math.max(1, Math.ceil(hit.retryAfterMs / 1000))));
    }

    const toItem = (item: { id: string; title: string } | null): AgreementItem[] =>
      item ? [{ itemId: item.id, title: item.title }] : [];
    const proposed = Agreement.propose({
      id: this.ids.next(),
      kind: command.kind,
      proposerId: command.userId,
      counterpartyId: counterparty.userId,
      proposerItems: given.flatMap(toItem),
      counterpartyItems: received.flatMap(toItem),
      price: command.price,
      pricePaidBy: command.pricePaidBy,
      delivery: command.delivery,
      shippingCost: command.shippingCost,
      shippingPaidBy: command.shippingPaidBy,
      shippingDetails: command.shippingDetails,
      terms: command.terms,
      now,
    });
    if (!proposed.ok) return proposed;
    const agreement = proposed.value;

    // Reservar primero: si otro acuerdo se adelantó con algún ítem, no queda nada registrado.
    const reserved = await this.inventory.reserve(
      agreement.id,
      command.userId,
      agreement.proposerItemIds,
    );
    if (!reserved.ok) return reserved;
    try {
      await this.agreements.insert(agreement);
    } catch (error) {
      await this.inventory.release(agreement.id, agreement.proposerItemIds);
      throw error;
    }
    await this.events.publish(agreement.pullEvents());
    return this.view(agreement);
  }

  private findItems(ids: readonly string[]) {
    return Promise.all(ids.map((id) => this.inventory.find(id)));
  }
}

interface TransitionCommand {
  readonly userId: string;
  readonly agreementId: string;
  readonly expectedVersion?: number | undefined;
}

type TransitionError = NotFoundError | ConflictError | ForbiddenError | ValidationError;

/**
 * La otra parte acepta los términos. Antes se reservan sus ítems; si alguno ya no está
 * disponible, el acuerdo sigue propuesto (409 `item_unavailable`).
 */
export class AcceptAgreement extends AgreementUseCase {
  constructor(
    agreements: AgreementRepository,
    directory: Directory,
    private readonly inventory: Inventory,
    private readonly blocks: Blocks,
    private readonly clock: Clock,
    private readonly events: DomainEventPublisher,
  ) {
    super(agreements, directory);
  }

  async execute(command: TransitionCommand): Promise<Result<AgreementView, TransitionError>> {
    const loaded = await this.load(command.userId, command.agreementId);
    if (!loaded.ok) return loaded;
    const agreement = loaded.value;
    const next = agreement.accept(command.userId, this.clock.now());
    if (!next.ok) return next;
    if (command.expectedVersion !== undefined && command.expectedVersion !== agreement.version) {
      return err(versionConflict());
    }
    if (await this.blocks.areBlocked(agreement.proposerId, agreement.counterpartyId)) {
      return err(new ForbiddenError('agreement_not_allowed'));
    }
    const itemIds = agreement.counterpartyItemIds;
    const reserved = await this.inventory.reserve(agreement.id, command.userId, itemIds);
    if (!reserved.ok) return reserved;
    const saved = await this.persist(agreement, next.value, undefined);
    if (!saved.ok) {
      // Alguien se adelantó (p. ej. quien propuso lo retiró a la vez): se suelta lo reservado.
      await this.inventory.release(agreement.id, itemIds);
      return saved;
    }
    await this.events.publish(saved.value.pullEvents());
    return this.view(saved.value);
  }
}

/**
 * Transiciones que cierran el acuerdo sin cumplirlo (rechazar, cancelar): primero se guarda
 * el estado y después se liberan los ítems. Si algo falla entre medias, un ítem queda reservado
 * por un acuerdo cerrado, nunca libre con el acuerdo abierto.
 */
class ClosingTransition extends AgreementUseCase {
  constructor(
    agreements: AgreementRepository,
    directory: Directory,
    private readonly inventory: Inventory,
    private readonly transition: (
      agreement: Agreement,
      userId: string,
      now: Date,
    ) => ReturnType<Agreement['reject']>,
    private readonly clock: Clock,
    private readonly events: DomainEventPublisher,
  ) {
    super(agreements, directory);
  }

  async execute(command: TransitionCommand): Promise<Result<AgreementView, TransitionError>> {
    const loaded = await this.load(command.userId, command.agreementId);
    if (!loaded.ok) return loaded;
    const agreement = loaded.value;
    const next = this.transition(agreement, command.userId, this.clock.now());
    if (!next.ok) return next;
    const saved = await this.persist(agreement, next.value, command.expectedVersion);
    if (!saved.ok) return saved;
    await this.inventory.release(agreement.id, [
      ...agreement.proposerItemIds,
      ...agreement.counterpartyItemIds,
    ]);
    await this.events.publish(saved.value.pullEvents());
    return this.view(saved.value);
  }
}

/** La otra parte rechaza la propuesta. */
export class RejectAgreement extends ClosingTransition {
  constructor(
    agreements: AgreementRepository,
    directory: Directory,
    inventory: Inventory,
    clock: Clock,
    events: DomainEventPublisher,
  ) {
    super(
      agreements,
      directory,
      inventory,
      (a, userId, now) => a.reject(userId, now),
      clock,
      events,
    );
  }
}

/** Quien propuso retira la propuesta; ya aceptada, cualquiera de las dos partes la cancela. */
export class CancelAgreement extends ClosingTransition {
  constructor(
    agreements: AgreementRepository,
    directory: Directory,
    inventory: Inventory,
    clock: Clock,
    events: DomainEventPublisher,
  ) {
    super(
      agreements,
      directory,
      inventory,
      (a, userId, now) => a.cancel(userId, now),
      clock,
      events,
    );
  }
}

/**
 * Cada parte confirma que el acuerdo se cumplió. Al confirmar la segunda, queda cumplido y los
 * ítems de las dos partes pasan a vendidos y se liberan.
 */
export class ConfirmAgreement extends AgreementUseCase {
  constructor(
    agreements: AgreementRepository,
    directory: Directory,
    private readonly inventory: Inventory,
    private readonly clock: Clock,
    private readonly events: DomainEventPublisher,
  ) {
    super(agreements, directory);
  }

  async execute(command: TransitionCommand): Promise<Result<AgreementView, TransitionError>> {
    const loaded = await this.load(command.userId, command.agreementId);
    if (!loaded.ok) return loaded;
    const agreement = loaded.value;
    const next = agreement.confirm(command.userId, this.clock.now());
    if (!next.ok) return next;
    const saved = await this.persist(agreement, next.value, command.expectedVersion);
    if (!saved.ok) return saved;
    if (saved.value.status === 'fulfilled') {
      await this.inventory.handOver(agreement.id, [
        ...agreement.proposerItemIds,
        ...agreement.counterpartyItemIds,
      ]);
    }
    await this.events.publish(saved.value.pullEvents());
    return this.view(saved.value);
  }
}

/** Un acuerdo en el que participa quien consulta. */
export class GetAgreement extends AgreementUseCase {
  async execute(query: {
    userId: string;
    agreementId: string;
  }): Promise<Result<AgreementView, NotFoundError>> {
    const loaded = await this.load(query.userId, query.agreementId);
    return loaded.ok ? this.view(loaded.value) : loaded;
  }
}

/** Mis acuerdos, del más reciente al más antiguo, con filtro opcional por estado. */
export class ListAgreements extends AgreementUseCase {
  async execute(query: {
    userId: string;
    status?: AgreementStatus | undefined;
    limit: number;
    after?: Cursor;
  }): Promise<{ views: AgreementView[]; next: Cursor | null }> {
    const page = await this.agreements.page(
      query.userId,
      { status: query.status },
      query.limit,
      query.after,
    );
    const ids = new Set(page.items.flatMap((a) => [a.proposerId, a.counterpartyId]));
    const people = new Map((await this.directory.find([...ids])).map((p) => [p.userId, p]));
    const views = page.items.flatMap((agreement) => {
      const proposer = people.get(agreement.proposerId);
      const counterparty = people.get(agreement.counterpartyId);
      return proposer && counterparty ? [{ agreement, proposer, counterparty }] : [];
    });
    return { views, next: page.next };
  }
}
