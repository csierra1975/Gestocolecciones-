import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { InMemoryRateLimiter } from '../../../shared-kernel/testing/in-memory-rate-limiter.js';
import { RecordingEventPublisher } from '../../../shared-kernel/testing/recording-event-publisher.js';
import { SequentialIdGenerator } from '../../../shared-kernel/testing/sequential-id-generator.js';
import { InMemoryTradeRepository } from '../testing/in-memory-trade-repository.js';
import { FakeBlocks, FakeConductRecord, FakeDirectory, FakeInventory } from '../testing/fakes.js';
import {
  AcceptTrade,
  CancelTrade,
  ConfirmTrade,
  CountCompletedTrades,
  GetReputation,
  GetTrade,
  ListTrades,
  NEW_ACCOUNT_PROPOSALS_PER_DAY,
  ProposeTrade,
  RejectTrade,
  ReviewTrade,
} from './trading-use-cases.js';

const ADA = 'user-ada';
const BOB = 'user-bob';
const CAT = 'user-cat';
const ADA_COLLECTION = 'col-ada';
const BOB_COLLECTION = 'col-bob';
const OLD = new Date('2026-01-01T00:00:00.000Z');
const NOW = new Date('2026-06-01T10:00:00.000Z');

const person = (userId: string, since = OLD) => ({
  userId,
  handle: userId.replace('user-', ''),
  displayName: null,
  since,
});

function fixture(people = [person(ADA), person(BOB), person(CAT)]) {
  const trades = new InMemoryTradeRepository();
  const directory = new FakeDirectory(people);
  const inventory = new FakeInventory();
  inventory.addCollection(ADA_COLLECTION, ADA);
  inventory.addCollection(BOB_COLLECTION, BOB);
  inventory.addItem({ id: 'ada-1', ownerId: ADA, title: 'Chrono Trigger' });
  inventory.addItem({ id: 'ada-2', ownerId: ADA, title: 'Secret of Mana' });
  inventory.addItem({ id: 'bob-1', ownerId: BOB, title: 'Earthbound' });
  const blocks = new FakeBlocks();
  const clock = new FixedClock(NOW);
  const limiter = new InMemoryRateLimiter(clock);
  const events = new RecordingEventPublisher();
  const conduct = new FakeConductRecord();
  return {
    trades,
    conduct,
    inventory,
    blocks,
    events,
    propose: new ProposeTrade(
      trades,
      directory,
      inventory,
      blocks,
      limiter,
      new SequentialIdGenerator('trade'),
      clock,
      events,
    ),
    accept: new AcceptTrade(trades, directory, inventory, blocks, clock, events),
    reject: new RejectTrade(trades, directory, clock, events),
    cancel: new CancelTrade(trades, directory, clock, events),
    confirm: new ConfirmTrade(trades, directory, inventory, clock, events),
    review: new ReviewTrade(trades, directory, clock),
    reputation: new GetReputation(trades, directory, conduct, clock),
    countCompleted: new CountCompletedTrades(trades),
    get: new GetTrade(trades, directory),
    list: new ListTrades(trades, directory),
  };
}
type Fixture = ReturnType<typeof fixture>;

const offer = {
  userId: ADA,
  offeredItemId: 'ada-1',
  requestedItemId: 'bob-1',
  targetCollectionId: ADA_COLLECTION,
};

const proposed = async (f: Fixture) => {
  const result = await f.propose.execute(offer);
  if (!result.ok) throw new Error(`setup: ${result.error.code}`);
  return result.value.trade.id;
};
const accepted = async (f: Fixture) => {
  const tradeId = await proposed(f);
  const result = await f.accept.execute({
    userId: BOB,
    tradeId,
    targetCollectionId: BOB_COLLECTION,
  });
  if (!result.ok) throw new Error(`setup: ${result.error.code}`);
  return tradeId;
};
const code = (result: { ok: boolean; error?: { code: string } }) =>
  result.ok ? 'ok' : (result.error?.code ?? '?');

describe('proponer un intercambio', () => {
  it('crea la propuesta con los títulos, a quien tiene el ítem pedido, y publica el evento', async () => {
    const f = fixture();
    const result = await f.propose.execute({ ...offer, message: 'Te lo cambio' });
    expect(result.ok && result.value.trade.toProps()).toMatchObject({
      status: 'proposed',
      proposerId: ADA,
      receiverId: BOB,
      offeredTitle: 'Chrono Trigger',
      requestedTitle: 'Earthbound',
      message: 'Te lo cambio',
    });
    expect(result.ok && result.value.other.handle).toBe('bob');
    expect(f.events.published.map((e) => e.type)).toEqual(['TradeProposed']);
  });

  it('exige perfil', async () => {
    const f = fixture([person(BOB)]);
    expect(code(await f.propose.execute(offer))).toBe('profile_required');
  });

  it('el ítem ofrecido debe ser propio y estar en propiedad', async () => {
    const f = fixture();
    expect(code(await f.propose.execute({ ...offer, offeredItemId: 'bob-1' }))).toBe(
      'validation_failed',
    );
    expect(code(await f.propose.execute({ ...offer, offeredItemId: 'nada' }))).toBe(
      'validation_failed',
    );
  });

  it('lo pedido debe existir y ser público: lo oculto o privado es 404', async () => {
    const f = fixture();
    f.inventory.addItem({ id: 'bob-hidden', ownerId: BOB, hidden: true });
    f.inventory.addItem({ id: 'bob-private', ownerId: BOB, collectionPublic: false });
    for (const requestedItemId of ['nada', 'bob-hidden', 'bob-private']) {
      expect(code(await f.propose.execute({ ...offer, requestedItemId }))).toBe('item_not_found');
    }
  });

  it('no se pide un ítem propio', async () => {
    const f = fixture();
    expect(code(await f.propose.execute({ ...offer, requestedItemId: 'ada-2' }))).toBe(
      'validation_failed',
    );
  });

  it('un bloqueo en cualquier sentido lo impide, sin decir quién bloqueó', async () => {
    const f = fixture();
    f.blocks.pairs.push([BOB, ADA]);
    expect(code(await f.propose.execute(offer))).toBe('trade_not_allowed');
  });

  it('la colección de destino debe ser propia y del mismo tipo que lo recibido', async () => {
    const f = fixture();
    expect(code(await f.propose.execute({ ...offer, targetCollectionId: BOB_COLLECTION }))).toBe(
      'validation_failed',
    );
    f.inventory.addCollection('col-books', ADA, 'books');
    expect(code(await f.propose.execute({ ...offer, targetCollectionId: 'col-books' }))).toBe(
      'validation_failed',
    );
  });

  it('no admite dos propuestas abiertas entre los mismos ítems, pero sí tras cerrarse', async () => {
    const f = fixture();
    const tradeId = await proposed(f);
    expect(code(await f.propose.execute(offer))).toBe('trade_already_open');
    await f.cancel.execute({ userId: ADA, tradeId });
    expect(code(await f.propose.execute(offer))).toBe('ok');
  });

  it('limita las propuestas diarias de una cuenta nueva', async () => {
    const f = fixture([person(ADA, new Date('2026-05-30T00:00:00.000Z')), person(BOB)]);
    for (let i = 0; i < NEW_ACCOUNT_PROPOSALS_PER_DAY; i++) {
      f.inventory.addItem({ id: `ada-n${String(i)}`, ownerId: ADA });
      expect(code(await f.propose.execute({ ...offer, offeredItemId: `ada-n${String(i)}` }))).toBe(
        'ok',
      );
    }
    expect(code(await f.propose.execute(offer))).toBe('too_many_requests');
  });
});

describe('aceptar, rechazar y cancelar', () => {
  it('acepta quien recibe, fijando su colección, y publica el evento', async () => {
    const f = fixture();
    const tradeId = await proposed(f);
    const result = await f.accept.execute({
      userId: BOB,
      tradeId,
      targetCollectionId: BOB_COLLECTION,
    });
    expect(result.ok && result.value.trade.toProps()).toMatchObject({
      status: 'accepted',
      receiverCollectionId: BOB_COLLECTION,
      version: 2,
    });
    expect(f.events.published.map((e) => e.type)).toEqual(['TradeProposed', 'TradeAccepted']);
  });

  it('quien propone no puede aceptar su propia propuesta', async () => {
    const f = fixture();
    const tradeId = await proposed(f);
    expect(
      code(await f.accept.execute({ userId: ADA, tradeId, targetCollectionId: ADA_COLLECTION })),
    ).toBe('trade_not_allowed');
  });

  it('una persona ajena ve un 404, igual que si no existiera', async () => {
    const f = fixture();
    const tradeId = await proposed(f);
    expect(code(await f.get.execute({ userId: CAT, tradeId }))).toBe('trade_not_found');
    expect(code(await f.reject.execute({ userId: CAT, tradeId }))).toBe('trade_not_found');
    expect(code(await f.get.execute({ userId: BOB, tradeId: 'nada' }))).toBe('trade_not_found');
  });

  it('al aceptar se comprueba que lo ofrecido sigue disponible, el bloqueo y el tipo de colección', async () => {
    const f = fixture();
    const tradeId = await proposed(f);
    const accept = (targetCollectionId: string) =>
      f.accept.execute({ userId: BOB, tradeId, targetCollectionId });
    expect(code(await accept(ADA_COLLECTION))).toBe('validation_failed');
    f.blocks.pairs.push([ADA, BOB]);
    expect(code(await accept(BOB_COLLECTION))).toBe('trade_not_allowed');
    f.blocks.pairs.length = 0;
    await f.inventory.release('ada-1', ADA);
    expect(code(await accept(BOB_COLLECTION))).toBe('trade_item_unavailable');
  });

  it('rechaza quien recibe; quien propone no rechaza', async () => {
    const f = fixture();
    const tradeId = await proposed(f);
    expect(code(await f.reject.execute({ userId: ADA, tradeId }))).toBe('trade_not_allowed');
    const result = await f.reject.execute({ userId: BOB, tradeId });
    expect(result.ok && result.value.trade.status).toBe('rejected');
  });

  it('cancela quien propone; una vez aceptada, también quien recibe', async () => {
    const f = fixture();
    const tradeId = await proposed(f);
    expect(code(await f.cancel.execute({ userId: BOB, tradeId }))).toBe('trade_not_allowed');
    const g = fixture();
    const id = await accepted(g);
    const result = await g.cancel.execute({ userId: BOB, tradeId: id });
    expect(result.ok && result.value.trade.status).toBe('cancelled');
  });

  it('un estado final no admite más transiciones: 409', async () => {
    const f = fixture();
    const tradeId = await proposed(f);
    await f.reject.execute({ userId: BOB, tradeId });
    expect(code(await f.cancel.execute({ userId: ADA, tradeId }))).toBe('trade_invalid_transition');
    expect(
      code(await f.accept.execute({ userId: BOB, tradeId, targetCollectionId: BOB_COLLECTION })),
    ).toBe('trade_invalid_transition');
  });

  it('bloqueo optimista: una versión antigua da conflicto y no cambia nada', async () => {
    const f = fixture();
    const tradeId = await proposed(f);
    const stale = await f.reject.execute({ userId: BOB, tradeId, expectedVersion: 5 });
    expect(code(stale)).toBe('trade_version_conflict');
    expect((await f.trades.findById(tradeId))?.status).toBe('proposed');
    const fresh = await f.reject.execute({ userId: BOB, tradeId, expectedVersion: 1 });
    expect(code(fresh)).toBe('ok');
  });

  it('dos transiciones a la vez: solo una gana', async () => {
    const f = fixture();
    const tradeId = await proposed(f);
    const results = await Promise.all([
      f.reject.execute({ userId: BOB, tradeId }),
      f.cancel.execute({ userId: ADA, tradeId }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.map(code).filter((c) => c !== 'ok')[0]).toBe('trade_version_conflict');
  });
});

describe('confirmar y completar', () => {
  it('la primera confirmación deja el intercambio aceptado y no mueve ítems', async () => {
    const f = fixture();
    const tradeId = await accepted(f);
    const result = await f.confirm.execute({ userId: ADA, tradeId });
    expect(result.ok && result.value.trade.toProps()).toMatchObject({
      status: 'accepted',
      proposerConfirmed: true,
    });
    expect(f.inventory.copies).toEqual([]);
    expect(code(await f.confirm.execute({ userId: ADA, tradeId }))).toBe('trade_already_confirmed');
  });

  it('con las dos confirmaciones cada persona recibe una copia y los originales pasan a vendidos', async () => {
    const f = fixture();
    const tradeId = await accepted(f);
    await f.confirm.execute({ userId: ADA, tradeId });
    const done = await f.confirm.execute({ userId: BOB, tradeId });
    expect(done.ok && done.value.trade.status).toBe('completed');
    expect(f.inventory.copies).toEqual([
      { id: 'copy-1', collectionId: BOB_COLLECTION, ownerId: BOB },
      { id: 'copy-2', collectionId: ADA_COLLECTION, ownerId: ADA },
    ]);
    expect(f.inventory.items.get('ada-1')?.status).toBe('sold');
    expect(f.inventory.items.get('bob-1')?.status).toBe('sold');
    expect(f.events.published.map((e) => e.type)).toContain('TradeCompleted');
  });

  it('si un ítem ya no está disponible, no se completa ni se copia nada', async () => {
    const f = fixture();
    const tradeId = await accepted(f);
    await f.confirm.execute({ userId: ADA, tradeId });
    await f.inventory.release('bob-1', BOB);
    expect(code(await f.confirm.execute({ userId: BOB, tradeId }))).toBe('trade_item_unavailable');
    expect(f.inventory.copies).toEqual([]);
    expect((await f.trades.findById(tradeId))?.status).toBe('accepted');
  });

  it('si falla la segunda copia, deshace la primera y el intercambio sigue aceptado', async () => {
    const f = fixture();
    const tradeId = await accepted(f);
    await f.confirm.execute({ userId: ADA, tradeId });
    f.inventory.failCopyOf = 'bob-1';
    expect(code(await f.confirm.execute({ userId: BOB, tradeId }))).toBe('collection_not_found');
    expect(f.inventory.discarded).toEqual(f.inventory.copies);
    expect(f.inventory.items.get('ada-1')?.status).toBe('owned');
    expect((await f.trades.findById(tradeId))?.status).toBe('accepted');
  });

  it('si la segunda entrega falla, el primer original vuelve a estar en propiedad', async () => {
    const f = fixture();
    const tradeId = await accepted(f);
    await f.confirm.execute({ userId: ADA, tradeId });
    const release = f.inventory.release.bind(f.inventory);
    f.inventory.release = async (itemId, ownerId) => {
      // Bob entrega su ítem por otro lado justo antes de la segunda entrega.
      if (itemId === 'bob-1') await release('bob-1', BOB);
      return release(itemId, ownerId);
    };
    expect(code(await f.confirm.execute({ userId: BOB, tradeId }))).toBe('trade_item_unavailable');
    expect(f.inventory.items.get('ada-1')?.status).toBe('owned');
    expect(f.inventory.discarded).toEqual(f.inventory.copies);
    expect((await f.trades.findById(tradeId))?.status).toBe('accepted');
  });

  it('si alguien cancela mientras se completa, se deshace todo y los originales siguen en propiedad', async () => {
    const f = fixture();
    const tradeId = await accepted(f);
    await f.confirm.execute({ userId: ADA, tradeId });
    const release = f.inventory.release.bind(f.inventory);
    let cancelled = false;
    f.inventory.release = async (itemId, ownerId) => {
      if (!cancelled) {
        cancelled = true;
        await f.cancel.execute({ userId: ADA, tradeId });
      }
      return release(itemId, ownerId);
    };
    expect(code(await f.confirm.execute({ userId: BOB, tradeId }))).toBe('trade_version_conflict');
    expect(f.inventory.items.get('ada-1')?.status).toBe('owned');
    expect(f.inventory.items.get('bob-1')?.status).toBe('owned');
    expect(f.inventory.discarded).toEqual(f.inventory.copies);
    expect((await f.trades.findById(tradeId))?.status).toBe('cancelled');
  });

  it.each([
    ['la primera copia', 'throwOnCopyOf', 'ada-1'],
    ['la segunda copia', 'throwOnCopyOf', 'bob-1'],
    ['la segunda entrega', 'throwOnReleaseOf', 'bob-1'],
  ] as const)('una excepción en %s deshace lo hecho y se relanza', async (_, fail, itemId) => {
    const f = fixture();
    const tradeId = await accepted(f);
    await f.confirm.execute({ userId: ADA, tradeId });
    f.inventory[fail] = itemId;
    await expect(f.confirm.execute({ userId: BOB, tradeId })).rejects.toThrow('boom');
    expect(f.inventory.discarded).toEqual(f.inventory.copies);
    expect(f.inventory.items.get('ada-1')?.status).toBe('owned');
    expect(f.inventory.items.get('bob-1')?.status).toBe('owned');
    expect((await f.trades.findById(tradeId))?.status).toBe('accepted');
  });

  it('si no se puede guardar el intercambio completado, se deshace todo', async () => {
    const f = fixture();
    const tradeId = await accepted(f);
    await f.confirm.execute({ userId: ADA, tradeId });
    f.trades.update = () => Promise.reject(new Error('db boom'));
    await expect(f.confirm.execute({ userId: BOB, tradeId })).rejects.toThrow('db boom');
    expect(f.inventory.discarded).toEqual(f.inventory.copies);
    expect(f.inventory.items.get('ada-1')?.status).toBe('owned');
    expect(f.inventory.items.get('bob-1')?.status).toBe('owned');
  });

  it('si además falla un paso al deshacer, intenta el resto y el error nombra el intercambio', async () => {
    const f = fixture();
    const tradeId = await accepted(f);
    await f.confirm.execute({ userId: ADA, tradeId });
    f.inventory.throwOnReleaseOf = 'bob-1';
    f.inventory.restore = () => Promise.reject(new Error('restore boom'));
    await expect(f.confirm.execute({ userId: BOB, tradeId })).rejects.toThrow(tradeId);
    expect(f.inventory.discarded).toEqual(f.inventory.copies);
  });

  it('desde propuesta no se confirma', async () => {
    const f = fixture();
    const tradeId = await proposed(f);
    expect(code(await f.confirm.execute({ userId: ADA, tradeId }))).toBe(
      'trade_invalid_transition',
    );
  });
});

describe('consultar', () => {
  it('lista los intercambios propios con la otra persona y filtra por estado', async () => {
    const f = fixture();
    const first = await proposed(f);
    await f.reject.execute({ userId: BOB, tradeId: first });
    f.inventory.addItem({ id: 'bob-2', ownerId: BOB });
    await f.propose.execute({ ...offer, requestedItemId: 'bob-2' });

    const all = await f.list.execute({ userId: BOB, limit: 10 });
    expect(all.views.map((v) => v.other.handle)).toEqual(['ada', 'ada']);
    const open = await f.list.execute({ userId: ADA, status: 'proposed', limit: 10 });
    expect(open.views).toHaveLength(1);
    expect((await f.list.execute({ userId: CAT, limit: 10 })).views).toEqual([]);
  });
});

const completed = async (f: Fixture) => {
  const tradeId = await accepted(f);
  await f.confirm.execute({ userId: ADA, tradeId });
  await f.confirm.execute({ userId: BOB, tradeId });
  return tradeId;
};

describe('valorar y reputación', () => {
  it('cada parte valora una vez a la otra tras completarse, y solo ella lo ve en su vista', async () => {
    const f = fixture();
    const tradeId = await completed(f);
    const result = await f.review.execute({ userId: ADA, tradeId, rating: 5, comment: ' Genial ' });
    expect(result.ok && result.value.review?.toProps()).toMatchObject({
      rating: 5,
      comment: 'Genial',
      reviewerId: ADA,
      revieweeId: BOB,
    });
    const bobView = await f.get.execute({ userId: BOB, tradeId });
    expect(bobView.ok && bobView.value.review).toBeNull();
    expect(code(await f.review.execute({ userId: ADA, tradeId, rating: 1 }))).toBe(
      'review_already_sent',
    );
    expect(code(await f.review.execute({ userId: BOB, tradeId, rating: 4 }))).toBe('ok');
  });

  it('no se valora un intercambio sin completar, ajeno ni con datos inválidos', async () => {
    const f = fixture();
    const open = await accepted(f);
    expect(code(await f.review.execute({ userId: ADA, tradeId: open, rating: 5 }))).toBe(
      'trade_not_completed',
    );
    const g = fixture();
    const done = await completed(g);
    expect(code(await g.review.execute({ userId: CAT, tradeId: done, rating: 5 }))).toBe(
      'trade_not_found',
    );
    for (const bad of [{ rating: 0 }, { rating: 6 }, { rating: 5, comment: 'mira www.x.es' }]) {
      expect(code(await g.review.execute({ userId: ADA, tradeId: done, ...bad }))).toBe(
        'validation_failed',
      );
    }
  });

  it('la reputación pública cuenta intercambios y promedia con un decimal', async () => {
    const f = fixture();
    expect(await f.reputation.execute({ handle: 'bob' })).toMatchObject({
      value: {
        level: 'newcomer',
        completedTrades: 0,
        reviewCount: 0,
        averageRating: null,
        memberSince: OLD,
      },
    });
    const tradeId = await completed(f);
    await f.review.execute({ userId: ADA, tradeId, rating: 5 });
    expect(await f.reputation.execute({ handle: 'bob' })).toMatchObject({
      value: {
        handle: 'bob',
        level: 'reliable',
        completedTrades: 1,
        reviewCount: 1,
        averageRating: 5,
      },
    });
    expect(code(await f.reputation.execute({ handle: 'nadie' }))).toBe('profile_not_found');
  });

  it('cuenta los intercambios completados de cada parte', async () => {
    const f = fixture();
    expect(await f.countCompleted.execute({ userId: ADA })).toBe(0);
    await completed(f);
    expect(await f.countCompleted.execute({ userId: ADA })).toBe(1);
    expect(await f.countCompleted.execute({ userId: BOB })).toBe(1);
    expect(await f.countCompleted.execute({ userId: CAT })).toBe(0);
  });

  it('las denuncias confirmadas bajan el nivel sin publicarse', async () => {
    const f = fixture();
    const tradeId = await completed(f);
    await f.review.execute({ userId: ADA, tradeId, rating: 5 });
    f.conduct.confirmed.set(BOB, 2);
    const result = await f.reputation.execute({ handle: 'bob' });
    expect(result.ok && result.value.level).toBe('newcomer');
    expect(result.ok && Object.keys(result.value).sort()).toEqual([
      'averageRating',
      'completedTrades',
      'handle',
      'level',
      'memberSince',
      'reviewCount',
    ]);
  });
});
