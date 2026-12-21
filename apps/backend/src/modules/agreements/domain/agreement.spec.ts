import { Agreement, type ProposeAgreementProps } from './agreement.js';

const ADA = 'user-ada';
const BOB = 'user-bob';
const CAT = 'user-cat';
const NOW = new Date('2026-06-01T10:00:00.000Z');
const LATER = new Date('2026-06-02T10:00:00.000Z');

const sale = (overrides: Partial<ProposeAgreementProps> = {}) =>
  Agreement.propose({
    id: 'agr-1',
    kind: 'sale',
    proposerId: ADA,
    counterpartyId: BOB,
    proposerItems: [{ itemId: 'ada-1', title: 'Ico' }],
    counterpartyItems: [],
    price: { amountMinor: 4500, currency: 'EUR' },
    delivery: 'shipping',
    shippingCost: { amountMinor: 500, currency: 'EUR' },
    shippingPaidBy: 'counterparty',
    shippingDetails: '  Correos certificado  ',
    terms: 'Con caja y manual',
    now: NOW,
    ...overrides,
  });

const codes = (result: ReturnType<typeof sale>) =>
  result.ok ? [] : result.error.issues.map((i) => `${i.path}:${i.code}`);

function proposed(): Agreement {
  const result = sale();
  if (!result.ok) throw new Error('setup');
  return result.value;
}

function step(result: ReturnType<Agreement['accept']>): Agreement {
  if (!result.ok) throw new Error(result.error.code);
  return result.value;
}

describe('Agreement', () => {
  it('registra una venta: paga quien no entrega ítems, con textos limpios', () => {
    const agreement = proposed();
    expect(agreement.toProps()).toMatchObject({
      status: 'proposed',
      version: 1,
      pricePaidBy: 'counterparty',
      shippingPaidBy: 'counterparty',
      shippingDetails: 'Correos certificado',
    });
    expect(agreement.pullEvents().map((e) => e.type)).toEqual(['AgreementProposed']);
  });

  it('una compra (quien propone recibe los ítems) la paga quien propone', () => {
    const result = sale({
      proposerItems: [],
      counterpartyItems: [{ itemId: 'bob-1', title: 'Okami' }],
    });
    expect(result.ok && result.value.toProps().pricePaidBy).toBe('proposer');
  });

  it('valida la forma de una venta', () => {
    expect(codes(sale({ price: undefined }))).toContain('price:required');
    expect(codes(sale({ proposerItems: [] }))).toContain('givenItemIds:required');
    expect(
      codes(sale({ counterpartyItems: [{ itemId: 'bob-1', title: 'Okami' }] })),
    ).toContain('receivedItemIds:sale_one_side');
    expect(codes(sale({ pricePaidBy: 'proposer' }))).toContain('pricePaidBy:invalid_value');
    expect(codes(sale({ price: { amountMinor: 0, currency: 'EUR' } }))).toContain(
      'price.amountMinor:invalid_amount',
    );
    expect(codes(sale({ price: { amountMinor: 10, currency: 'XXX' } }))).toContain(
      'price.currency:invalid_currency',
    );
  });

  it('un intercambio lleva ítems de los dos lados y la compensación dice quién paga', () => {
    const exchange = (overrides: Partial<ProposeAgreementProps>) =>
      sale({
        kind: 'exchange',
        price: undefined,
        counterpartyItems: [{ itemId: 'bob-1', title: 'Okami' }],
        ...overrides,
      });
    const plain = exchange({});
    expect(plain.ok && plain.value.toProps().price).toBeNull();
    expect(codes(exchange({ counterpartyItems: [] }))).toContain('receivedItemIds:required');
    expect(codes(exchange({ price: { amountMinor: 1000, currency: 'EUR' } }))).toContain(
      'pricePaidBy:required',
    );
    expect(codes(exchange({ pricePaidBy: 'proposer' }))).toContain('price:required');
    const compensated = exchange({
      price: { amountMinor: 1000, currency: 'EUR' },
      pricePaidBy: 'proposer',
    });
    expect(compensated.ok && compensated.value.toProps().pricePaidBy).toBe('proposer');
  });

  it('valida el envío, los textos y las partes', () => {
    expect(codes(sale({ delivery: 'in_person' }))).toContain('shippingCost:not_applicable');
    expect(codes(sale({ shippingPaidBy: undefined }))).toContain('shippingPaidBy:required');
    expect(codes(sale({ terms: 'Mira www.estafa.example' }))).toContain(
      'terms:links_not_allowed',
    );
    expect(codes(sale({ shippingDetails: 'x'.repeat(501) }))).toContain(
      'shippingDetails:too_long',
    );
    expect(codes(sale({ counterpartyId: ADA }))).toContain('counterpartyHandle:self_agreement');
    expect(
      codes(
        sale({
          kind: 'exchange',
          counterpartyItems: [{ itemId: 'ada-1', title: 'Ico' }],
          price: undefined,
        }),
      ),
    ).toContain('givenItemIds:duplicate');
    const inPerson = sale({ delivery: 'in_person', shippingCost: undefined, shippingPaidBy: undefined });
    expect(inPerson.ok && inPerson.value.toProps().shippingCost).toBeNull();
  });

  it('solo la otra parte acepta o rechaza; quien propone retira', () => {
    const agreement = proposed();
    expect(agreement.actionsFor(ADA)).toEqual(['cancel']);
    expect(agreement.actionsFor(BOB)).toEqual(['accept', 'reject']);
    expect(agreement.actionsFor(CAT)).toEqual([]);
    const byProposer = agreement.accept(ADA, LATER);
    expect(!byProposer.ok && byProposer.error.code).toBe('agreement_not_allowed');
    const accepted = step(agreement.accept(BOB, LATER));
    expect(accepted.toProps()).toMatchObject({ status: 'accepted', acceptedAt: LATER, version: 2 });
    expect(accepted.pullEvents().map((e) => e.type)).toEqual(['AgreementAccepted']);
    expect(step(agreement.reject(BOB, LATER)).status).toBe('rejected');
    expect(step(agreement.cancel(ADA, LATER)).status).toBe('cancelled');
    const cancelByBob = agreement.cancel(BOB, LATER);
    expect(!cancelByBob.ok && cancelByBob.error.code).toBe('agreement_not_allowed');
  });

  it('aceptado, se cumple cuando confirman las dos partes, y cualquiera cancela', () => {
    const accepted = step(proposed().accept(BOB, LATER));
    expect(accepted.actionsFor(ADA)).toEqual(['cancel', 'confirm']);
    const half = step(accepted.confirm(ADA, LATER));
    expect(half.status).toBe('accepted');
    expect(half.pullEvents()).toEqual([]);
    const twice = half.confirm(ADA, LATER);
    expect(!twice.ok && twice.error.code).toBe('agreement_already_confirmed');
    const done = step(half.confirm(BOB, LATER));
    expect(done.toProps()).toMatchObject({ status: 'fulfilled', fulfilledAt: LATER });
    expect(done.pullEvents().map((e) => e.type)).toEqual(['AgreementFulfilled']);
    expect(done.actionsFor(ADA)).toEqual([]);
    const reopen = done.cancel(ADA, LATER);
    expect(!reopen.ok && reopen.error.code).toBe('agreement_invalid_transition');
    const cancelled = step(accepted.cancel(BOB, LATER));
    expect(cancelled.pullEvents()).toMatchObject([{ type: 'AgreementCancelled', byId: BOB }]);
  });
});
