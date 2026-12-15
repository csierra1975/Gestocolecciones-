import {
  ConflictError,
  ForbiddenError,
  ValidationError,
} from '../../../shared-kernel/domain/domain-error.js';
import { err, ok, type Result } from '../../../shared-kernel/domain/result.js';
import { TRADE_MESSAGE_MAX_LENGTH, type TradeStatus } from '@gestocolecciones/contracts';
import type { TradeEvent } from './trade-events.js';

export type { TradeStatus };

export const TRADE_ACTIONS = ['accept', 'reject', 'cancel', 'confirm'] as const;
export type TradeAction = (typeof TRADE_ACTIONS)[number];

export interface TradeProps {
  readonly id: string;
  readonly proposerId: string;
  readonly receiverId: string;
  readonly offeredItemId: string;
  readonly requestedItemId: string;
  /** Títulos al proponer: los ítems cambian de estado al completarse y el historial debe seguir legible. */
  readonly offeredTitle: string;
  readonly requestedTitle: string;
  /** Colección de quien propone donde guardará lo que reciba. */
  readonly proposerCollectionId: string;
  /** Colección de quien recibe la propuesta donde guardará lo que reciba; se fija al aceptar. */
  readonly receiverCollectionId: string | null;
  readonly message: string | null;
  readonly status: TradeStatus;
  readonly proposerConfirmed: boolean;
  readonly receiverConfirmed: boolean;
  /** Bloqueo optimista: cada transición suma uno. */
  readonly version: number;
  readonly createdAt: Date;
  readonly updatedAt: Date;
}

export type TradeError = ConflictError | ForbiddenError | ValidationError;

const invalidTransition = () => new ConflictError('trade_invalid_transition');
const notAllowed = () => new ForbiddenError('trade_not_allowed');

/** Cambios que produce una transición; `Trade` les suma versión y fecha. */
interface Transition {
  readonly changes: Partial<TradeProps>;
  /** Evento que produce, si cambia de estado; confirmar solo una parte no lo produce. */
  readonly event?: (trade: TradeProps, actorId: string, now: Date) => TradeEvent;
}

interface Context {
  readonly actorId: string;
  /** Solo al aceptar: colección donde quien acepta guardará lo que reciba. */
  readonly collectionId?: string | undefined;
}

/**
 * Patrón State: cada estado sabe qué transiciones admite y quién puede hacerlas. Las que no
 * admite dan un conflicto (409); las que admite pero no le tocan a quien actúa, un prohibido (403).
 */
interface TradeState {
  readonly status: TradeStatus;
  accept?(trade: TradeProps, context: Context): Result<Transition, TradeError>;
  reject?(trade: TradeProps, context: Context): Result<Transition, TradeError>;
  cancel?(trade: TradeProps, context: Context): Result<Transition, TradeError>;
  confirm?(trade: TradeProps, context: Context): Result<Transition, TradeError>;
}

/** Ejecuta la acción en el estado actual; si el estado no la define, es una transición inválida. */
function run(
  state: TradeState,
  action: TradeAction,
  trade: TradeProps,
  context: Context,
): Result<Transition, TradeError> {
  switch (action) {
    case 'accept':
      return state.accept ? state.accept(trade, context) : err(invalidTransition());
    case 'reject':
      return state.reject ? state.reject(trade, context) : err(invalidTransition());
    case 'cancel':
      return state.cancel ? state.cancel(trade, context) : err(invalidTransition());
    case 'confirm':
      return state.confirm ? state.confirm(trade, context) : err(invalidTransition());
  }
}

const base = (trade: TradeProps) => ({
  tradeId: trade.id,
  proposerId: trade.proposerId,
  receiverId: trade.receiverId,
});

class Proposed implements TradeState {
  readonly status = 'proposed' as const;

  accept(trade: TradeProps, context: Context): Result<Transition, TradeError> {
    if (context.actorId !== trade.receiverId) return err(notAllowed());
    if (!context.collectionId) {
      return err(new ValidationError([{ path: 'targetCollectionId', code: 'required' }]));
    }
    return ok({
      changes: { status: 'accepted', receiverCollectionId: context.collectionId },
      event: (t, _actor, now) => ({ type: 'TradeAccepted', occurredAt: now, ...base(t) }),
    });
  }

  reject(trade: TradeProps, context: Context): Result<Transition, TradeError> {
    if (context.actorId !== trade.receiverId) return err(notAllowed());
    return ok({
      changes: { status: 'rejected' },
      event: (t, _actor, now) => ({ type: 'TradeRejected', occurredAt: now, ...base(t) }),
    });
  }

  /** Antes de que la otra persona responda, solo retira la propuesta quien la hizo. */
  cancel(trade: TradeProps, context: Context): Result<Transition, TradeError> {
    if (context.actorId !== trade.proposerId) return err(notAllowed());
    return ok(cancelled());
  }
}

class Accepted implements TradeState {
  readonly status = 'accepted' as const;

  cancel(): Result<Transition, TradeError> {
    return ok(cancelled());
  }

  /** Cada parte confirma que el intercambio es real; al confirmar las dos se completa. */
  confirm(trade: TradeProps, context: Context): Result<Transition, TradeError> {
    const isProposer = context.actorId === trade.proposerId;
    const alreadyConfirmed = isProposer ? trade.proposerConfirmed : trade.receiverConfirmed;
    if (alreadyConfirmed) return err(new ConflictError('trade_already_confirmed'));
    const proposerConfirmed = trade.proposerConfirmed || isProposer;
    const receiverConfirmed = trade.receiverConfirmed || !isProposer;
    if (proposerConfirmed && receiverConfirmed) {
      return ok({
        changes: { status: 'completed', proposerConfirmed, receiverConfirmed },
        event: (t, _actor, now) => ({ type: 'TradeCompleted', occurredAt: now, ...base(t) }),
      });
    }
    return ok({ changes: { proposerConfirmed, receiverConfirmed } });
  }
}

/** Estados finales: no admiten ninguna transición. */
class Rejected implements TradeState {
  readonly status = 'rejected' as const;
}
class Cancelled implements TradeState {
  readonly status = 'cancelled' as const;
}
class Completed implements TradeState {
  readonly status = 'completed' as const;
}

function cancelled(): Transition {
  return {
    changes: { status: 'cancelled' },
    event: (t, actorId, now) => ({
      type: 'TradeCancelled',
      occurredAt: now,
      byId: actorId,
      ...base(t),
    }),
  };
}

const STATES: Readonly<Record<TradeStatus, TradeState>> = {
  proposed: new Proposed(),
  accepted: new Accepted(),
  rejected: new Rejected(),
  cancelled: new Cancelled(),
  completed: new Completed(),
};

export interface ProposeTradeProps {
  readonly id: string;
  readonly proposerId: string;
  readonly receiverId: string;
  readonly offeredItemId: string;
  readonly requestedItemId: string;
  readonly offeredTitle: string;
  readonly requestedTitle: string;
  readonly proposerCollectionId: string;
  readonly message?: string | undefined;
  readonly now: Date;
}

const LINK_PATTERN = /https?:\/\/|www\./i;

/** Texto plano: sin caracteres de control y sin espacios de más. */
export function sanitizeTradeMessage(raw: string): string {
  let text = '';
  for (const char of raw.replace(/\r\n?/g, '\n')) {
    const code = char.charCodeAt(0);
    if (code === 10 || code === 9 || (code >= 32 && code !== 127)) text += char;
  }
  return text.trim();
}

/**
 * Intercambio de un ítem por otro entre dos personas (agregado raíz, ADR 044). Inmutable: cada
 * transición devuelve un intercambio nuevo con la versión siguiente y sus eventos pendientes.
 */
export class Trade {
  private readonly events: TradeEvent[] = [];

  private constructor(private readonly props: TradeProps) {}

  static propose(input: ProposeTradeProps): Result<Trade, ValidationError> {
    const issues = [];
    if (input.proposerId === input.receiverId)
      issues.push({ path: 'requestedItemId', code: 'own_item' });
    if (input.offeredItemId === input.requestedItemId) {
      issues.push({ path: 'requestedItemId', code: 'same_item' });
    }
    const message = sanitizeTradeMessage(input.message ?? '') || null;
    if (message && message.length > TRADE_MESSAGE_MAX_LENGTH) {
      issues.push({ path: 'message', code: 'too_long' });
    }
    // Sin enlaces: es la vía más corriente de spam y no hacen falta para acordar un cambio.
    if (message && LINK_PATTERN.test(message))
      issues.push({ path: 'message', code: 'links_not_allowed' });
    if (issues.length > 0) return err(new ValidationError(issues));
    const trade = new Trade({
      id: input.id,
      proposerId: input.proposerId,
      receiverId: input.receiverId,
      offeredItemId: input.offeredItemId,
      requestedItemId: input.requestedItemId,
      offeredTitle: input.offeredTitle,
      requestedTitle: input.requestedTitle,
      proposerCollectionId: input.proposerCollectionId,
      receiverCollectionId: null,
      message,
      status: 'proposed',
      proposerConfirmed: false,
      receiverConfirmed: false,
      version: 1,
      createdAt: input.now,
      updatedAt: input.now,
    });
    trade.events.push({ type: 'TradeProposed', occurredAt: input.now, ...base(trade.props) });
    return ok(trade);
  }

  static restore(props: TradeProps): Trade {
    return new Trade({ ...props });
  }

  accept(actorId: string, collectionId: string, now: Date): Result<Trade, TradeError> {
    return this.apply(
      run(STATES[this.props.status], 'accept', this.props, { actorId, collectionId }),
      actorId,
      now,
    );
  }

  reject(actorId: string, now: Date): Result<Trade, TradeError> {
    return this.apply(
      run(STATES[this.props.status], 'reject', this.props, { actorId }),
      actorId,
      now,
    );
  }

  cancel(actorId: string, now: Date): Result<Trade, TradeError> {
    return this.apply(
      run(STATES[this.props.status], 'cancel', this.props, { actorId }),
      actorId,
      now,
    );
  }

  confirm(actorId: string, now: Date): Result<Trade, TradeError> {
    return this.apply(
      run(STATES[this.props.status], 'confirm', this.props, { actorId }),
      actorId,
      now,
    );
  }

  /** Lo que `userId` puede hacer ahora mismo; vacío si no participa o el intercambio terminó. */
  actionsFor(userId: string): readonly TradeAction[] {
    if (!this.involves(userId)) return [];
    const state = STATES[this.props.status];
    const context = { actorId: userId, collectionId: 'probe' };
    return TRADE_ACTIONS.filter((action) => run(state, action, this.props, context).ok);
  }

  involves(userId: string): boolean {
    return userId === this.props.proposerId || userId === this.props.receiverId;
  }

  /** Eventos pendientes de publicar; se vacían al leerlos. */
  pullEvents(): TradeEvent[] {
    return this.events.splice(0);
  }

  get id(): string {
    return this.props.id;
  }
  get status(): TradeStatus {
    return this.props.status;
  }
  get version(): number {
    return this.props.version;
  }
  get proposerId(): string {
    return this.props.proposerId;
  }
  get receiverId(): string {
    return this.props.receiverId;
  }

  toProps(): TradeProps {
    return { ...this.props };
  }

  private apply(
    transition: Result<Transition, TradeError>,
    actorId: string,
    now: Date,
  ): Result<Trade, TradeError> {
    if (!transition.ok) return transition;
    const next = new Trade({
      ...this.props,
      ...transition.value.changes,
      version: this.props.version + 1,
      updatedAt: now,
    });
    if (transition.value.event) {
      next.events.push(transition.value.event(next.props, actorId, now));
    }
    return ok(next);
  }
}
