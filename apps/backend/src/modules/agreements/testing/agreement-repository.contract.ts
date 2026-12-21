import type { AgreementRepository } from '../application/ports/agreement-repository.js';
import { Agreement, type AgreementProps } from '../domain/agreement.js';
import { Money } from '../../../shared-kernel/domain/money.js';

export const CONTRACT_ADA = '00000000-0000-7000-8000-000000000001';
export const CONTRACT_BOB = '00000000-0000-7000-8000-000000000002';
export const CONTRACT_CAT = '00000000-0000-7000-8000-000000000003';

const T0 = new Date('2026-06-01T10:00:00.000Z');
let counter = 0;
const nextId = () => `00000000-0000-7000-8000-00000000e${String(++counter).padStart(3, '0')}`;

const eur = (amountMinor: number): Money => {
  const money = Money.of(amountMinor, 'EUR');
  if (!money.ok) throw new Error('setup');
  return money.value;
};

export const anAgreement = (overrides: Partial<AgreementProps> = {}): Agreement =>
  Agreement.restore({
    id: nextId(),
    kind: 'sale',
    proposerId: CONTRACT_ADA,
    counterpartyId: CONTRACT_BOB,
    proposerItems: [{ itemId: '00000000-0000-7000-8000-0000000a0001', title: 'Ico' }],
    counterpartyItems: [],
    price: eur(4500),
    pricePaidBy: 'counterparty',
    delivery: 'shipping',
    shippingCost: eur(500),
    shippingPaidBy: 'counterparty',
    shippingDetails: 'Correos, certificado',
    terms: 'Con caja y manual',
    status: 'proposed',
    proposerConfirmed: false,
    counterpartyConfirmed: false,
    version: 1,
    createdAt: T0,
    acceptedAt: null,
    fulfilledAt: null,
    updatedAt: T0,
    ...overrides,
  });

/** Contrato de AgreementRepository, para el fake y el adaptador de PostgreSQL. */
export function agreementRepositoryContract(
  name: string,
  setup: () => Promise<AgreementRepository>,
) {
  describe(`AgreementRepository (${name})`, () => {
    let repo: AgreementRepository;

    beforeEach(async () => {
      repo = await setup();
    });

    it('guarda un acuerdo y lo lee igual', async () => {
      const agreement = anAgreement();
      await repo.insert(agreement);
      expect((await repo.findById(agreement.id))?.toProps()).toEqual(agreement.toProps());
      expect(await repo.findById('00000000-0000-7000-8000-00000000ffff')).toBeNull();
    });

    it('guarda un intercambio sin dinero ni envío', async () => {
      const agreement = anAgreement({
        kind: 'exchange',
        counterpartyItems: [{ itemId: '00000000-0000-7000-8000-0000000b0001', title: 'Okami' }],
        price: null,
        pricePaidBy: null,
        delivery: 'in_person',
        shippingCost: null,
        shippingPaidBy: null,
        shippingDetails: null,
        terms: null,
      });
      await repo.insert(agreement);
      expect((await repo.findById(agreement.id))?.toProps()).toEqual(agreement.toProps());
    });

    it('actualiza solo desde la versión anterior (bloqueo optimista)', async () => {
      const agreement = anAgreement();
      await repo.insert(agreement);
      const accepted = agreement.accept(CONTRACT_BOB, new Date('2026-06-02T10:00:00.000Z'));
      if (!accepted.ok) throw new Error('setup');
      expect(await repo.update(accepted.value)).toBe(true);
      expect(await repo.update(accepted.value)).toBe(false);
      const stored = await repo.findById(agreement.id);
      expect(stored?.toProps()).toEqual(accepted.value.toProps());
    });

    it('de dos transiciones simultáneas desde la misma versión solo gana una', async () => {
      const agreement = anAgreement();
      await repo.insert(agreement);
      const now = new Date('2026-06-02T10:00:00.000Z');
      const accepted = agreement.accept(CONTRACT_BOB, now);
      const cancelled = agreement.cancel(CONTRACT_ADA, now);
      if (!accepted.ok || !cancelled.ok) throw new Error('setup');
      const results = await Promise.all([
        repo.update(accepted.value),
        repo.update(cancelled.value),
      ]);
      expect(results.filter(Boolean)).toHaveLength(1);
    });

    it('pagina los acuerdos de una persona, el más reciente primero, con filtro', async () => {
      const older = anAgreement({ updatedAt: new Date('2026-06-01T10:00:00.000Z') });
      const newer = anAgreement({
        proposerId: CONTRACT_BOB,
        counterpartyId: CONTRACT_ADA,
        status: 'accepted',
        updatedAt: new Date('2026-06-03T10:00:00.000Z'),
      });
      const others = anAgreement({ proposerId: CONTRACT_BOB, counterpartyId: CONTRACT_CAT });
      for (const a of [older, newer, others]) await repo.insert(a);

      const first = await repo.page(CONTRACT_ADA, {}, 1);
      expect(first.items.map((a) => a.id)).toEqual([newer.id]);
      if (!first.next) throw new Error('falta el cursor');
      const second = await repo.page(CONTRACT_ADA, {}, 1, first.next);
      expect(second.items.map((a) => a.id)).toEqual([older.id]);
      expect(second.next).toBeNull();
      const accepted = await repo.page(CONTRACT_ADA, { status: 'accepted' }, 10);
      expect(accepted.items.map((a) => a.id)).toEqual([newer.id]);
      expect((await repo.page(CONTRACT_CAT, {}, 10)).items.map((a) => a.id)).toEqual([others.id]);
    });
  });
}
