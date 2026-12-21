import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { InMemoryItemRepository } from '../testing/in-memory-item-repository.js';
import { anItem } from '../testing/item.builder.js';
import {
  HandOverReservedItems,
  ReleaseReservedItems,
  ReserveItems,
} from './agreement-items.use-cases.js';

const ADA = '00000000-0000-7000-8000-000000000001';
const BOB = '00000000-0000-7000-8000-000000000002';
const AGREEMENT = '00000000-0000-7000-8000-00000000a001';
const ITEM_1 = '00000000-0000-7000-8000-0000000a0001';
const ITEM_2 = '00000000-0000-7000-8000-0000000a0002';

async function fixture() {
  const items = new InMemoryItemRepository();
  await items.insert(anItem().withId(ITEM_1).ownedBy(ADA).build());
  await items.insert(anItem().withId(ITEM_2).ownedBy(ADA).build());
  const clock = new FixedClock(new Date('2026-05-01T10:00:00.000Z'));
  return {
    items,
    reserve: new ReserveItems(items, clock),
    release: new ReleaseReservedItems(items, clock),
    handOver: new HandOverReservedItems(items, clock),
  };
}

const lockOf = async (items: InMemoryItemRepository, id: string) =>
  (await items.findById(id))?.toProps().lockedBy;

describe('reservas de ítems para acuerdos', () => {
  it('reserva todos los ítems de la persona', async () => {
    const f = await fixture();
    const result = await f.reserve.execute({
      ownerId: ADA,
      agreementId: AGREEMENT,
      itemIds: [ITEM_1, ITEM_2],
    });
    expect(result.ok).toBe(true);
    expect(await lockOf(f.items, ITEM_1)).toBe(AGREEMENT);
    expect(await lockOf(f.items, ITEM_2)).toBe(AGREEMENT);
  });

  it('si uno no se puede reservar, no reserva ninguno', async () => {
    const f = await fixture();
    await f.items.reserve(ITEM_2, ADA, '00000000-0000-7000-8000-00000000a0ff', new Date());
    const result = await f.reserve.execute({
      ownerId: ADA,
      agreementId: AGREEMENT,
      itemIds: [ITEM_1, ITEM_2],
    });
    expect(!result.ok && result.error.code).toBe('item_unavailable');
    expect(await lockOf(f.items, ITEM_1)).toBeNull();
  });

  it('no reserva ítems de otra persona', async () => {
    const f = await fixture();
    const result = await f.reserve.execute({
      ownerId: BOB,
      agreementId: AGREEMENT,
      itemIds: [ITEM_1],
    });
    expect(result.ok).toBe(false);
  });

  it('libera y entrega solo lo que reservaba ese acuerdo', async () => {
    const f = await fixture();
    await f.reserve.execute({ ownerId: ADA, agreementId: AGREEMENT, itemIds: [ITEM_1, ITEM_2] });
    await f.release.execute({ agreementId: AGREEMENT, itemIds: [ITEM_1] });
    expect(await lockOf(f.items, ITEM_1)).toBeNull();
    await f.handOver.execute({ agreementId: AGREEMENT, itemIds: [ITEM_1, ITEM_2] });
    expect((await f.items.findById(ITEM_1))?.toProps().status).toBe('owned');
    const second = (await f.items.findById(ITEM_2))?.toProps();
    expect([second?.status, second?.lockedBy]).toEqual(['sold', null]);
  });
});
