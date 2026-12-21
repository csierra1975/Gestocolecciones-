import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { InMemoryRateLimiter } from '../../../shared-kernel/testing/in-memory-rate-limiter.js';
import { RecordingEventPublisher } from '../../../shared-kernel/testing/recording-event-publisher.js';
import { SequentialIdGenerator } from '../../../shared-kernel/testing/sequential-id-generator.js';
import { Agreement } from '../domain/agreement.js';
import { FakeBlocks, FakeDirectory, FakeInventory } from '../testing/fakes.js';
import { InMemoryAgreementRepository } from '../testing/in-memory-agreement-repository.js';
import {
  AcceptAgreement,
  CancelAgreement,
  ConfirmAgreement,
  GetAgreement,
  ListAgreements,
  NEW_ACCOUNT_PROPOSALS_PER_DAY,
  ProposeAgreement,
  RejectAgreement,
  type ProposeAgreementCommand,
} from './agreement-use-cases.js';

const ADA = 'user-ada';
const BOB = 'user-bob';
const CAT = 'user-cat';
const OLD = new Date('2026-01-01T00:00:00.000Z');
const NOW = new Date('2026-06-01T10:00:00.000Z');

const person = (userId: string, since = OLD) => ({
  userId,
  handle: userId.replace('user-', ''),
  displayName: null,
  since,
});

function fixture(people = [person(ADA), person(BOB), person(CAT)]) {
  const agreements = new InMemoryAgreementRepository();
  const directory = new FakeDirectory(people);
  const inventory = new FakeInventory();
  inventory.addItem({ id: 'ada-1', ownerId: ADA, title: 'Ico' });
  inventory.addItem({ id: 'ada-2', ownerId: ADA, title: 'Okami' });
  inventory.addItem({ id: 'bob-1', ownerId: BOB, title: 'Rez' });
  inventory.addItem({ id: 'bob-hidden', ownerId: BOB, hidden: true });
  const blocks = new FakeBlocks();
  const clock = new FixedClock(NOW);
  const events = new RecordingEventPublisher();
  const deps = [agreements, directory, inventory] as const;
  return {
    agreements,
    inventory,
    blocks,
    events,
    propose: new ProposeAgreement(
      ...deps,
      blocks,
      new InMemoryRateLimiter(clock),
      new SequentialIdGenerator('agr'),
      clock,
      events,
    ),
    accept: new AcceptAgreement(...deps, blocks, clock, events),
    reject: new RejectAgreement(...deps, clock, events),
    cancel: new CancelAgreement(...deps, clock, events),
    confirm: new ConfirmAgreement(...deps, clock, events),
    get: new GetAgreement(agreements, directory),
    list: new ListAgreements(agreements, directory),
  };
}

const saleCommand = (
  overrides: Partial<ProposeAgreementCommand> = {},
): ProposeAgreementCommand => ({
  userId: ADA,
  kind: 'sale',
  counterpartyHandle: 'bob',
  givenItemIds: ['ada-1', 'ada-2'],
  receivedItemIds: [],
  price: { amountMinor: 6000, currency: 'EUR' },
  delivery: 'shipping',
  shippingCost: { amountMinor: 500, currency: 'EUR' },
  shippingPaidBy: 'counterparty',
  shippingDetails: 'Correos, certificado',
  ...overrides,
});

async function proposedSale(f: ReturnType<typeof fixture>, overrides = {}): Promise<Agreement> {
  const result = await f.propose.execute(saleCommand(overrides));
  if (!result.ok) throw new Error(result.error.code);
  return result.value.agreement;
}

describe('acuerdos', () => {
  it('propone una venta, guarda los títulos y reserva mis ítems', async () => {
    const f = fixture();
    const agreement = await proposedSale(f);
    expect(agreement.toProps().proposerItems).toEqual([
      { itemId: 'ada-1', title: 'Ico' },
      { itemId: 'ada-2', title: 'Okami' },
    ]);
    expect(f.inventory.lockOf('ada-1')).toBe(agreement.id);
    expect(f.inventory.lockOf('ada-2')).toBe(agreement.id);
    expect(f.events.published.map((e) => e.type)).toEqual(['AgreementProposed']);
  });

  it('un ítem reservado no entra en otro acuerdo', async () => {
    const f = fixture();
    await proposedSale(f, { givenItemIds: ['ada-1'] });
    const again = await f.propose.execute(saleCommand({ counterpartyHandle: 'cat' }));
    expect(!again.ok && again.error.code).toBe('validation_failed');
    expect(f.inventory.lockOf('ada-2')).toBeNull();
  });

  it('exige perfil, otra persona sin bloqueos e ítems disponibles', async () => {
    const noProfile = fixture([person(BOB)]);
    const missing = await noProfile.propose.execute(saleCommand());
    expect(!missing.ok && missing.error.code).toBe('profile_required');

    const f = fixture();
    const unknown = await f.propose.execute(saleCommand({ counterpartyHandle: 'nadie' }));
    expect(!unknown.ok && unknown.error.code).toBe('profile_not_found');
    const self = await f.propose.execute(saleCommand({ counterpartyHandle: 'ada' }));
    expect(!self.ok && self.error.code).toBe('validation_failed');
    const notMine = await f.propose.execute(saleCommand({ givenItemIds: ['bob-1'] }));
    expect(!notMine.ok && notMine.error.code).toBe('validation_failed');
    const hidden = await f.propose.execute(
      saleCommand({ givenItemIds: [], receivedItemIds: ['bob-hidden'] }),
    );
    expect(!hidden.ok && hidden.error.code).toBe('item_not_found');
    f.blocks.pairs.push([BOB, ADA]);
    const blocked = await f.propose.execute(saleCommand());
    expect(!blocked.ok && blocked.error.code).toBe('agreement_not_allowed');
    expect(f.inventory.lockOf('ada-1')).toBeNull();
  });

  it('las cuentas nuevas tienen un límite diario de propuestas', async () => {
    const f = fixture([person(ADA, NOW), person(BOB)]);
    for (let i = 0; i < NEW_ACCOUNT_PROPOSALS_PER_DAY; i += 1) {
      f.inventory.addItem({ id: `ada-extra-${String(i)}`, ownerId: ADA });
      const result = await f.propose.execute(
        saleCommand({ givenItemIds: [`ada-extra-${String(i)}`] }),
      );
      expect(result.ok).toBe(true);
    }
    const limited = await f.propose.execute(saleCommand());
    expect(!limited.ok && limited.error.code).toBe('too_many_requests');
  });

  it('al aceptar se reservan los ítems de la otra parte', async () => {
    const f = fixture();
    const proposed = await proposedSale(f, {
      kind: 'exchange',
      givenItemIds: ['ada-1'],
      receivedItemIds: ['bob-1'],
      price: undefined,
    });
    expect(f.inventory.lockOf('bob-1')).toBeNull();
    const accepted = await f.accept.execute({
      userId: BOB,
      agreementId: proposed.id,
      expectedVersion: 1,
    });
    expect(accepted.ok && accepted.value.agreement.status).toBe('accepted');
    expect(f.inventory.lockOf('bob-1')).toBe(proposed.id);
  });

  it('si el ítem de la otra parte ya no está libre, el acuerdo sigue propuesto', async () => {
    const f = fixture();
    const proposed = await proposedSale(f, {
      kind: 'exchange',
      givenItemIds: ['ada-1'],
      receivedItemIds: ['bob-1'],
      price: undefined,
    });
    await f.inventory.reserve('otro', BOB, ['bob-1']);
    const accepted = await f.accept.execute({ userId: BOB, agreementId: proposed.id });
    expect(!accepted.ok && accepted.error.code).toBe('item_unavailable');
    expect((await f.agreements.findById(proposed.id))?.status).toBe('proposed');
  });

  it('con una versión vieja no acepta ni reserva nada', async () => {
    const f = fixture();
    const proposed = await proposedSale(f, {
      kind: 'exchange',
      givenItemIds: ['ada-1'],
      receivedItemIds: ['bob-1'],
      price: undefined,
    });
    // Quien propuso lo retira a la vez: el guardado de la aceptación pierde.
    const racing = await f.agreements.findById(proposed.id);
    if (!racing) throw new Error('setup');
    const cancelled = racing.cancel(ADA, NOW);
    if (!cancelled.ok) throw new Error('setup');
    const originalUpdate = f.agreements.update.bind(f.agreements);
    let first = true;
    f.agreements.update = async (a) => {
      if (first) {
        first = false;
        await originalUpdate(cancelled.value);
      }
      return originalUpdate(a);
    };
    const accepted = await f.accept.execute({ userId: BOB, agreementId: proposed.id });
    expect(!accepted.ok && accepted.error.code).toBe('agreement_version_conflict');
    expect(f.inventory.lockOf('bob-1')).toBeNull();
    const stale = await f.reject.execute({
      userId: BOB,
      agreementId: proposed.id,
      expectedVersion: 1,
    });
    expect(!stale.ok && stale.error.code).toBe('agreement_invalid_transition');
  });

  it('rechazar o cancelar libera los ítems', async () => {
    const f = fixture();
    const first = await proposedSale(f, { givenItemIds: ['ada-1'] });
    const rejected = await f.reject.execute({ userId: BOB, agreementId: first.id });
    expect(rejected.ok && rejected.value.agreement.status).toBe('rejected');
    expect(f.inventory.lockOf('ada-1')).toBeNull();

    const second = await proposedSale(f, { givenItemIds: ['ada-1'] });
    await f.accept.execute({ userId: BOB, agreementId: second.id });
    const cancelled = await f.cancel.execute({ userId: BOB, agreementId: second.id });
    expect(cancelled.ok && cancelled.value.agreement.status).toBe('cancelled');
    expect(f.inventory.lockOf('ada-1')).toBeNull();
  });

  it('cumplido, los ítems de las dos partes pasan a vendidos', async () => {
    const f = fixture();
    const proposed = await proposedSale(f, {
      kind: 'exchange',
      givenItemIds: ['ada-1'],
      receivedItemIds: ['bob-1'],
      price: undefined,
    });
    await f.accept.execute({ userId: BOB, agreementId: proposed.id });
    await f.confirm.execute({ userId: ADA, agreementId: proposed.id });
    expect(f.inventory.items.get('ada-1')?.status).toBe('owned');
    const done = await f.confirm.execute({ userId: BOB, agreementId: proposed.id });
    expect(done.ok && done.value.agreement.status).toBe('fulfilled');
    expect(f.inventory.items.get('ada-1')).toMatchObject({ status: 'sold', lockedBy: null });
    expect(f.inventory.items.get('bob-1')).toMatchObject({ status: 'sold', lockedBy: null });
  });

  it('un acuerdo ajeno no existe y la lista solo trae los míos', async () => {
    const f = fixture();
    const proposed = await proposedSale(f);
    const other = await f.get.execute({ userId: CAT, agreementId: proposed.id });
    expect(!other.ok && other.error.code).toBe('agreement_not_found');
    const cancel = await f.cancel.execute({ userId: CAT, agreementId: proposed.id });
    expect(!cancel.ok && cancel.error.code).toBe('agreement_not_found');
    const mine = await f.get.execute({ userId: BOB, agreementId: proposed.id });
    expect(mine.ok && [mine.value.proposer.handle, mine.value.counterparty.handle]).toEqual([
      'ada',
      'bob',
    ]);
    expect((await f.list.execute({ userId: BOB, limit: 10 })).views).toHaveLength(1);
    expect((await f.list.execute({ userId: CAT, limit: 10 })).views).toHaveLength(0);
  });
});
