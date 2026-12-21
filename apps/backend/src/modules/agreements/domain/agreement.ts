import {
  AGREEMENT_ITEMS_MAX,
  AGREEMENT_SHIPPING_DETAILS_MAX_LENGTH,
  AGREEMENT_TERMS_MAX_LENGTH,
  type AgreementKind,
  type AgreementParty,
  type AgreementStatus,
  type DeliveryMethod,
} from '@gestocolecciones/contracts';
import {
  ConflictError,
  ForbiddenError,
  ValidationError,
  type FieldIssue,
} from '../../../shared-kernel/domain/domain-error.js';
import { Money } from '../../../shared-kernel/domain/money.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import type { AgreementEvent } from './agreement-events.js';

export type { AgreementKind, AgreementParty, AgreementStatus, DeliveryMethod };

export const AGREEMENT_ACTIONS = ['accept', 'reject', 'cancel', 'confirm'] as const;
export type AgreementAction = (typeof AGREEMENT_ACTIONS)[number];

/** Un ítem del acuerdo, con el título que tenía al registrarse: el historial sigue legible. */
export interface AgreementItem {
  readonly itemId: string;
  readonly title: string;
}

export interface AgreementProps {
  readonly id: string;
  readonly kind: AgreementKind;
  readonly proposerId: string;
  readonly counterpartyId: string;
  /** Lo que entrega quien propone. */
  readonly proposerItems: readonly AgreementItem[];
  /** Lo que entrega la otra parte. */
  readonly counterpartyItems: readonly AgreementItem[];
  readonly price: Money | null;
  readonly pricePaidBy: AgreementParty | null;
  readonly delivery: DeliveryMethod;
  readonly shippingCost: Money | null;
  readonly shippingPaidBy: AgreementParty | null;
  readonly shippingDetails: string | null;
  readonly terms: string | null;
  readonly status: AgreementStatus;
  readonly proposerConfirmed: boolean;
  readonly counterpartyConfirmed: boolean;
  /** Bloqueo optimista: cada transición suma uno. */
  readonly version: number;
  readonly createdAt: Date;
  readonly acceptedAt: Date | null;
  readonly fulfilledAt: Date | null;
  readonly updatedAt: Date;
}

export interface MoneyInput {
  readonly amountMinor: number;
  readonly currency: string;
}

export interface ProposeAgreementProps {
  readonly id: string;
  readonly kind: AgreementKind;
  readonly proposerId: string;
  readonly counterpartyId: string;
  readonly proposerItems: readonly AgreementItem[];
  readonly counterpartyItems: readonly AgreementItem[];
  readonly price?: MoneyInput | undefined;
  readonly pricePaidBy?: AgreementParty | undefined;
  readonly delivery: DeliveryMethod;
  readonly shippingCost?: MoneyInput | undefined;
  readonly shippingPaidBy?: AgreementParty | undefined;
  readonly shippingDetails?: string | undefined;
  readonly terms?: string | undefined;
  readonly now: Date;
}

export type AgreementError = ConflictError | ForbiddenError | ValidationError;

const invalidTransition = () => new ConflictError('agreement_invalid_transition');
const notAllowed = () => new ForbiddenError('agreement_not_allowed');

const LINK = /https?:\/\/|www\./i;

/** Texto plano: sin caracteres de control y sin espacios de más. */
function plain(raw: string): string {
  let text = '';
  for (const char of raw.replace(/\r\n?/g, '\n')) {
    const code = char.charCodeAt(0);
    if (code === 10 || code === 9 || (code >= 32 && code !== 127)) text += char;
  }
  return text.trim();
}

/** Texto libre opcional: plano, con su máximo y sin enlaces (la vía más corriente de estafa). */
function freeText(
  raw: string | undefined,
  path: string,
  max: number,
  issues: FieldIssue[],
): string | null {
  const text = raw === undefined ? '' : plain(raw);
  if (text.length > max) issues.push({ path, code: 'too_long' });
  else if (LINK.test(text)) issues.push({ path, code: 'links_not_allowed' });
  return text === '' ? null : text;
}

function money(
  input: MoneyInput | undefined,
  path: string,
  issues: FieldIssue[],
  positive: boolean,
): Money | null {
  if (!input) return null;
  const parsed = Money.of(input.amountMinor, input.currency);
  if (!parsed.ok) {
    issues.push(...parsed.error.issues.map((i) => ({ ...i, path: `${path}.${i.path}` })));
    return null;
  }
  if (positive && parsed.value.amountMinor === 0) {
    issues.push({ path: `${path}.amountMinor`, code: 'invalid_amount' });
    return null;
  }
  return parsed.value;
}

/**
 * Qué se entrega y quién paga, según el tipo. En una compraventa los ítems van de un solo lado y
 * paga el otro; en un intercambio hay ítems de los dos lados y el dinero, si lo hay, es una
 * compensación que paga quien se indique.
 */
function checkShape(input: ProposeAgreementProps, issues: FieldIssue[]): AgreementParty | null {
  const mine = input.proposerItems.length;
  const theirs = input.counterpartyItems.length;
  if (input.kind === 'sale') {
    if (mine === 0 && theirs === 0) issues.push({ path: 'givenItemIds', code: 'required' });
    if (mine > 0 && theirs > 0) issues.push({ path: 'receivedItemIds', code: 'sale_one_side' });
    if (!input.price) issues.push({ path: 'price', code: 'required' });
    // Paga quien no entrega ítems.
    const payer: AgreementParty = mine > 0 ? 'counterparty' : 'proposer';
    if (input.pricePaidBy !== undefined && input.pricePaidBy !== payer) {
      issues.push({ path: 'pricePaidBy', code: 'invalid_value' });
    }
    return payer;
  }
  if (mine === 0) issues.push({ path: 'givenItemIds', code: 'required' });
  if (theirs === 0) issues.push({ path: 'receivedItemIds', code: 'required' });
  if (input.price && !input.pricePaidBy) issues.push({ path: 'pricePaidBy', code: 'required' });
  if (!input.price && input.pricePaidBy) issues.push({ path: 'price', code: 'required' });
  return input.pricePaidBy ?? null;
}

/** Cambios que produce una transición; `Agreement` les suma versión y fecha. */
interface Transition {
  readonly changes: Partial<AgreementProps>;
  readonly event?: AgreementEvent['type'];
}

/**
 * Patrón State, como los intercambios (ADR 044): cada estado sabe qué transiciones admite y
 * quién puede hacerlas. Las que no admite dan 409; las que no le tocan a quien actúa, 403.
 */
interface AgreementState {
  readonly status: AgreementStatus;
  accept?(a: AgreementProps, actorId: string, now: Date): Result<Transition, AgreementError>;
  reject?(a: AgreementProps, actorId: string, now: Date): Result<Transition, AgreementError>;
  cancel?(a: AgreementProps, actorId: string, now: Date): Result<Transition, AgreementError>;
  confirm?(a: AgreementProps, actorId: string, now: Date): Result<Transition, AgreementError>;
}

class Proposed implements AgreementState {
  readonly status = 'proposed' as const;

  /** Solo la otra parte acepta: sus términos pasan a ser de las dos. */
  accept(a: AgreementProps, actorId: string, now: Date): Result<Transition, AgreementError> {
    if (actorId !== a.counterpartyId) return err(notAllowed());
    return ok({ changes: { status: 'accepted', acceptedAt: now }, event: 'AgreementAccepted' });
  }

  reject(a: AgreementProps, actorId: string): Result<Transition, AgreementError> {
    if (actorId !== a.counterpartyId) return err(notAllowed());
    return ok({ changes: { status: 'rejected' }, event: 'AgreementRejected' });
  }

  /** Antes de que la otra parte responda, solo la retira quien la propuso. */
  cancel(a: AgreementProps, actorId: string): Result<Transition, AgreementError> {
    if (actorId !== a.proposerId) return err(notAllowed());
    return ok({ changes: { status: 'cancelled' }, event: 'AgreementCancelled' });
  }
}

class Accepted implements AgreementState {
  readonly status = 'accepted' as const;

  cancel(): Result<Transition, AgreementError> {
    return ok({ changes: { status: 'cancelled' }, event: 'AgreementCancelled' });
  }

  /** Cada parte confirma que se cumplió; al confirmar las dos, queda cumplido. */
  confirm(a: AgreementProps, actorId: string, now: Date): Result<Transition, AgreementError> {
    const isProposer = actorId === a.proposerId;
    if (isProposer ? a.proposerConfirmed : a.counterpartyConfirmed) {
      return err(new ConflictError('agreement_already_confirmed'));
    }
    const proposerConfirmed = a.proposerConfirmed || isProposer;
    const counterpartyConfirmed = a.counterpartyConfirmed || !isProposer;
    if (proposerConfirmed && counterpartyConfirmed) {
      return ok({
        changes: {
          status: 'fulfilled',
          proposerConfirmed,
          counterpartyConfirmed,
          fulfilledAt: now,
        },
        event: 'AgreementFulfilled',
      });
    }
    return ok({ changes: { proposerConfirmed, counterpartyConfirmed } });
  }
}

/** Estados finales: no admiten ninguna transición. */
class Final implements AgreementState {
  constructor(readonly status: AgreementStatus) {}
}

const STATES: Readonly<Record<AgreementStatus, AgreementState>> = {
  proposed: new Proposed(),
  accepted: new Accepted(),
  rejected: new Final('rejected'),
  cancelled: new Final('cancelled'),
  fulfilled: new Final('fulfilled'),
};

function run(
  action: AgreementAction,
  a: AgreementProps,
  actorId: string,
  now: Date,
): Result<Transition, AgreementError> {
  const state = STATES[a.status];
  switch (action) {
    case 'accept':
      return state.accept ? state.accept(a, actorId, now) : err(invalidTransition());
    case 'reject':
      return state.reject ? state.reject(a, actorId, now) : err(invalidTransition());
    case 'cancel':
      return state.cancel ? state.cancel(a, actorId, now) : err(invalidTransition());
    case 'confirm':
      return state.confirm ? state.confirm(a, actorId, now) : err(invalidTransition());
  }
}

/**
 * Constancia de un acuerdo de compraventa o intercambio entre dos personas (agregado raíz,
 * ADR 072). Solo registra lo pactado; no mueve dinero ni tiene valor legal. Inmutable: cada
 * transición devuelve un acuerdo nuevo con la versión siguiente y sus eventos pendientes.
 */
export class Agreement {
  private readonly events: AgreementEvent[] = [];

  private constructor(private readonly props: AgreementProps) {}

  static propose(input: ProposeAgreementProps): Result<Agreement, ValidationError> {
    const issues: FieldIssue[] = [];
    if (input.proposerId === input.counterpartyId) {
      issues.push({ path: 'counterpartyHandle', code: 'self_agreement' });
    }
    if (input.proposerItems.length > AGREEMENT_ITEMS_MAX) {
      issues.push({ path: 'givenItemIds', code: 'too_many' });
    }
    if (input.counterpartyItems.length > AGREEMENT_ITEMS_MAX) {
      issues.push({ path: 'receivedItemIds', code: 'too_many' });
    }
    const ids = [...input.proposerItems, ...input.counterpartyItems].map((i) => i.itemId);
    if (new Set(ids).size !== ids.length) issues.push({ path: 'givenItemIds', code: 'duplicate' });

    const pricePaidBy = checkShape(input, issues);
    const price = money(input.price, 'price', issues, true);

    let shippingCost: Money | null = null;
    if (input.delivery === 'shipping') {
      shippingCost = money(input.shippingCost, 'shippingCost', issues, false);
      if (input.shippingCost && !input.shippingPaidBy) {
        issues.push({ path: 'shippingPaidBy', code: 'required' });
      }
      if (!input.shippingCost && input.shippingPaidBy) {
        issues.push({ path: 'shippingCost', code: 'required' });
      }
    } else if (input.shippingCost || input.shippingPaidBy) {
      issues.push({ path: 'shippingCost', code: 'not_applicable' });
    }
    const shippingDetails = freeText(
      input.shippingDetails,
      'shippingDetails',
      AGREEMENT_SHIPPING_DETAILS_MAX_LENGTH,
      issues,
    );
    const terms = freeText(input.terms, 'terms', AGREEMENT_TERMS_MAX_LENGTH, issues);
    if (issues.length > 0) return err(new ValidationError(issues));

    const agreement = new Agreement({
      id: input.id,
      kind: input.kind,
      proposerId: input.proposerId,
      counterpartyId: input.counterpartyId,
      proposerItems: input.proposerItems.map((i) => ({ ...i })),
      counterpartyItems: input.counterpartyItems.map((i) => ({ ...i })),
      price,
      pricePaidBy: price ? pricePaidBy : null,
      delivery: input.delivery,
      shippingCost,
      shippingPaidBy: shippingCost ? (input.shippingPaidBy ?? null) : null,
      shippingDetails,
      terms,
      status: 'proposed',
      proposerConfirmed: false,
      counterpartyConfirmed: false,
      version: 1,
      createdAt: input.now,
      acceptedAt: null,
      fulfilledAt: null,
      updatedAt: input.now,
    });
    agreement.record('AgreementProposed', input.proposerId, input.now);
    return ok(agreement);
  }

  static restore(props: AgreementProps): Agreement {
    return new Agreement({ ...props });
  }

  accept(actorId: string, now: Date): Result<Agreement, AgreementError> {
    return this.apply('accept', actorId, now);
  }

  reject(actorId: string, now: Date): Result<Agreement, AgreementError> {
    return this.apply('reject', actorId, now);
  }

  cancel(actorId: string, now: Date): Result<Agreement, AgreementError> {
    return this.apply('cancel', actorId, now);
  }

  confirm(actorId: string, now: Date): Result<Agreement, AgreementError> {
    return this.apply('confirm', actorId, now);
  }

  /** Lo que `userId` puede hacer ahora mismo; vacío si no participa o el acuerdo terminó. */
  actionsFor(userId: string): readonly AgreementAction[] {
    if (!this.involves(userId)) return [];
    const at = this.props.updatedAt;
    return AGREEMENT_ACTIONS.filter((action) => run(action, this.props, userId, at).ok);
  }

  involves(userId: string): boolean {
    return userId === this.props.proposerId || userId === this.props.counterpartyId;
  }

  /** Si el acuerdo sigue abierto y, por tanto, reserva sus ítems. */
  get open(): boolean {
    return this.props.status === 'proposed' || this.props.status === 'accepted';
  }

  get proposerItemIds(): readonly string[] {
    return this.props.proposerItems.map((i) => i.itemId);
  }

  get counterpartyItemIds(): readonly string[] {
    return this.props.counterpartyItems.map((i) => i.itemId);
  }

  /** Eventos pendientes de publicar; se vacían al leerlos. */
  pullEvents(): AgreementEvent[] {
    return this.events.splice(0);
  }

  get id(): string {
    return this.props.id;
  }
  get status(): AgreementStatus {
    return this.props.status;
  }
  get version(): number {
    return this.props.version;
  }
  get proposerId(): string {
    return this.props.proposerId;
  }
  get counterpartyId(): string {
    return this.props.counterpartyId;
  }

  toProps(): AgreementProps {
    return { ...this.props };
  }

  private apply(
    action: AgreementAction,
    actorId: string,
    now: Date,
  ): Result<Agreement, AgreementError> {
    const transition = run(action, this.props, actorId, now);
    if (!transition.ok) return transition;
    const next = new Agreement({
      ...this.props,
      ...transition.value.changes,
      version: this.props.version + 1,
      updatedAt: now,
    });
    if (transition.value.event) next.record(transition.value.event, actorId, now);
    return ok(next);
  }

  private record(type: AgreementEvent['type'], actorId: string, now: Date): void {
    const base = {
      occurredAt: now,
      agreementId: this.props.id,
      proposerId: this.props.proposerId,
      counterpartyId: this.props.counterpartyId,
    };
    this.events.push(
      type === 'AgreementCancelled' ? { type, byId: actorId, ...base } : { type, ...base },
    );
  }
}
