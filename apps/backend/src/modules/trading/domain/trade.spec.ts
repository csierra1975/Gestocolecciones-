import { Trade, TRADE_ACTIONS, type TradeAction, type TradeStatus } from './trade.js';

const PROPOSER = 'u-proposer';
const RECEIVER = 'u-receiver';
const STRANGER = 'u-stranger';
const t0 = new Date('2026-06-01T10:00:00.000Z');
const t1 = new Date('2026-06-01T11:00:00.000Z');

const propose = (message?: string) => {
  const result = Trade.propose({
    id: 't1',
    proposerId: PROPOSER,
    receiverId: RECEIVER,
    offeredItemId: 'i-offered',
    requestedItemId: 'i-requested',
    offeredTitle: 'Chrono Trigger',
    requestedTitle: 'Earthbound',
    proposerCollectionId: 'c-proposer',
    now: t0,
    ...(message === undefined ? {} : { message }),
  });
  if (!result.ok) throw new Error('setup');
  return result.value;
};
const ok = <T>(r: { ok: boolean; value?: T }): T => {
  if (!r.ok) throw new Error('setup');
  return r.value as T;
};
const accepted = () => ok(propose().accept(RECEIVER, 'c-receiver', t1));
const completed = () => {
  const half = ok(accepted().confirm(PROPOSER, t1));
  return ok(half.confirm(RECEIVER, t1));
};
const rejected = () => ok(propose().reject(RECEIVER, t1));
const cancelled = () => ok(propose().cancel(PROPOSER, t1));

/** Un intercambio en cada estado, para probar todas las transiciones contra todos los estados. */
const IN_STATE: Record<TradeStatus, () => Trade> = {
  proposed: propose,
  accepted,
  rejected,
  cancelled,
  completed,
};

const perform = (trade: Trade, action: TradeAction, actor: string) => {
  switch (action) {
    case 'accept':
      return trade.accept(actor, 'c-receiver', t1);
    case 'reject':
      return trade.reject(actor, t1);
    case 'cancel':
      return trade.cancel(actor, t1);
    case 'confirm':
      return trade.confirm(actor, t1);
  }
};

describe('Trade', () => {
  describe('propuesta', () => {
    it('nace propuesta, sin confirmar, en la versión 1 y con su evento', () => {
      const trade = propose('  Hola\u0000  ');
      expect(trade.toProps()).toMatchObject({
        status: 'proposed',
        version: 1,
        message: 'Hola',
        receiverCollectionId: null,
        proposerConfirmed: false,
        receiverConfirmed: false,
      });
      expect(trade.pullEvents()).toEqual([
        {
          type: 'TradeProposed',
          occurredAt: t0,
          tradeId: 't1',
          proposerId: PROPOSER,
          receiverId: RECEIVER,
        },
      ]);
      expect(trade.pullEvents()).toEqual([]);
    });

    it('un mensaje vacío es ausencia de mensaje', () => {
      expect(propose('   ').toProps().message).toBeNull();
    });

    it('rechaza un mensaje demasiado largo, un ítem propio y el mismo ítem dos veces', () => {
      const base = {
        id: 't',
        proposerId: PROPOSER,
        receiverId: RECEIVER,
        offeredItemId: 'a',
        requestedItemId: 'b',
        offeredTitle: 'A',
        requestedTitle: 'B',
        proposerCollectionId: 'c',
        now: t0,
      };
      const long = Trade.propose({ ...base, message: 'x'.repeat(501) });
      expect(!long.ok && long.error.issues).toEqual([{ path: 'message', code: 'too_long' }]);
      const link = Trade.propose({ ...base, message: 'mira www.ejemplo.com' });
      expect(!link.ok && link.error.issues).toEqual([
        { path: 'message', code: 'links_not_allowed' },
      ]);
      const own = Trade.propose({ ...base, receiverId: PROPOSER });
      expect(!own.ok && own.error.issues).toEqual([{ path: 'requestedItemId', code: 'own_item' }]);
      const same = Trade.propose({ ...base, requestedItemId: 'a' });
      expect(!same.ok && same.error.issues).toEqual([
        { path: 'requestedItemId', code: 'same_item' },
      ]);
    });
  });

  describe('transiciones válidas', () => {
    it('quien recibe acepta: queda aceptada con su colección y la versión siguiente', () => {
      const trade = ok(propose().accept(RECEIVER, 'c-receiver', t1));
      expect(trade.toProps()).toMatchObject({
        status: 'accepted',
        receiverCollectionId: 'c-receiver',
        version: 2,
        updatedAt: t1,
      });
      expect(trade.pullEvents().map((e) => e.type)).toEqual(['TradeAccepted']);
    });

    it('quien recibe rechaza', () => {
      const trade = rejected();
      expect(trade.status).toBe('rejected');
      expect(trade.pullEvents().map((e) => e.type)).toEqual(['TradeRejected']);
    });

    it('quien propone retira la propuesta antes de que respondan', () => {
      const trade = cancelled();
      expect(trade.status).toBe('cancelled');
      expect(trade.pullEvents()).toMatchObject([{ type: 'TradeCancelled', byId: PROPOSER }]);
    });

    it('una vez aceptada, cualquiera de las dos partes puede cancelar', () => {
      for (const actor of [PROPOSER, RECEIVER]) {
        const trade = ok(accepted().cancel(actor, t1));
        expect(trade.status).toBe('cancelled');
        expect(trade.pullEvents()).toMatchObject([{ type: 'TradeCancelled', byId: actor }]);
      }
    });

    it('al confirmar una parte sigue aceptada y no hay evento; al confirmar las dos se completa', () => {
      const half = ok(accepted().confirm(PROPOSER, t1));
      expect(half.toProps()).toMatchObject({
        status: 'accepted',
        proposerConfirmed: true,
        receiverConfirmed: false,
        version: 3,
      });
      expect(half.pullEvents()).toEqual([]);
      const done = ok(half.confirm(RECEIVER, t1));
      expect(done.toProps()).toMatchObject({
        status: 'completed',
        proposerConfirmed: true,
        receiverConfirmed: true,
      });
      expect(done.pullEvents().map((e) => e.type)).toEqual(['TradeCompleted']);
    });

    it('da igual quién confirme primero', () => {
      const done = ok(ok(accepted().confirm(RECEIVER, t1)).confirm(PROPOSER, t1));
      expect(done.status).toBe('completed');
    });
  });

  describe('transiciones inválidas', () => {
    it('confirmar dos veces seguidas es un conflicto', () => {
      const half = ok(accepted().confirm(PROPOSER, t1));
      const again = half.confirm(PROPOSER, t1);
      expect(!again.ok && again.error.code).toBe('trade_already_confirmed');
    });

    it('aceptar sin colección de destino no es válido', () => {
      const trade = propose();
      const result = trade.accept(RECEIVER, '', t1);
      expect(!result.ok && result.error.code).toBe('validation_failed');
    });

    // Cada estado admite solo ciertas acciones; el resto da conflicto, sea quien sea.
    const ALLOWED: Record<TradeStatus, readonly TradeAction[]> = {
      proposed: ['accept', 'reject', 'cancel'],
      accepted: ['cancel', 'confirm'],
      rejected: [],
      cancelled: [],
      completed: [],
    };
    for (const status of Object.keys(IN_STATE) as TradeStatus[]) {
      for (const action of TRADE_ACTIONS) {
        if (ALLOWED[status].includes(action)) continue;
        it(`desde ${status} no se puede ${action}: conflicto, aunque sea para una parte`, () => {
          for (const actor of [PROPOSER, RECEIVER]) {
            const result = perform(IN_STATE[status](), action, actor);
            expect(!result.ok && result.error.code).toBe('trade_invalid_transition');
          }
        });
      }
    }

    it('solo quien recibe acepta o rechaza; quien propone no', () => {
      for (const action of ['accept', 'reject'] as const) {
        const result = perform(propose(), action, PROPOSER);
        expect(!result.ok && result.error.code).toBe('trade_not_allowed');
      }
    });

    it('antes de aceptarse, solo quien propone cancela; quien recibe rechaza', () => {
      const result = propose().cancel(RECEIVER, t1);
      expect(!result.ok && result.error.code).toBe('trade_not_allowed');
    });
  });

  describe('qué puede hacer cada persona', () => {
    it('propuesta: quien recibe acepta o rechaza; quien propone cancela', () => {
      expect(propose().actionsFor(RECEIVER)).toEqual(['accept', 'reject']);
      expect(propose().actionsFor(PROPOSER)).toEqual(['cancel']);
    });

    it('aceptada: ambas cancelan o confirman, y quien ya confirmó solo cancela', () => {
      expect(accepted().actionsFor(PROPOSER)).toEqual(['cancel', 'confirm']);
      expect(ok(accepted().confirm(PROPOSER, t1)).actionsFor(PROPOSER)).toEqual(['cancel']);
      expect(ok(accepted().confirm(PROPOSER, t1)).actionsFor(RECEIVER)).toEqual([
        'cancel',
        'confirm',
      ]);
    });

    it('un tercero no puede nada, y en un estado final nadie', () => {
      expect(propose().actionsFor(STRANGER)).toEqual([]);
      expect(completed().actionsFor(PROPOSER)).toEqual([]);
      expect(rejected().actionsFor(RECEIVER)).toEqual([]);
    });
  });
});
