import { describe, expect, it } from 'vitest';
import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { RecordingEventPublisher } from '../../../shared-kernel/testing/recording-event-publisher.js';
import { SequentialIdGenerator } from '../../../shared-kernel/testing/sequential-id-generator.js';
import { InMemoryLoanRepository } from '../testing/in-memory-loan-repository.js';
import { LendItem, ListLoans, RemindOverdueLoans, ReturnLoan } from './loan-use-cases.js';
import type { Directory, Inventory } from './ports/inventory.js';

const ADA = '00000000-0000-7000-8000-000000000001';
const BOB = '00000000-0000-7000-8000-000000000002';
const ITEM = '00000000-0000-7000-8000-00000000a001';
const NOW = new Date('2026-06-10T10:00:00.000Z');

function fixture(directory: Directory | null = null) {
  const loans = new InMemoryLoanRepository();
  const clock = new FixedClock(NOW);
  const events = new RecordingEventPublisher();
  const inventory: Inventory = {
    find: (id) =>
      Promise.resolve(id === ITEM ? { id: ITEM, ownerId: ADA, title: 'Chrono Trigger' } : null),
  };
  const people: Directory = directory ?? {
    find: (id) => Promise.resolve(id === ADA ? { handle: 'ada', displayName: 'Ada' } : null),
  };
  return {
    loans,
    clock,
    events,
    lend: new LendItem(loans, inventory, new SequentialIdGenerator('l'), clock),
    list: new ListLoans(loans, clock),
    giveBack: new ReturnLoan(loans, clock),
    remind: new RemindOverdueLoans(loans, people, events, clock),
  };
}

describe('LendItem', () => {
  it('presta un ítem propio y lo lista como activo', async () => {
    const f = fixture();
    const r = await f.lend.execute({ userId: ADA, itemId: ITEM, borrower: 'Marta' });
    expect(r.ok && r.value.toProps()).toMatchObject({ itemTitle: 'Chrono Trigger' });
    expect((await f.list.execute({ userId: ADA, status: 'active' })).length).toBe(1);
    expect((await f.list.execute({ userId: BOB, status: 'active' })).length).toBe(0);
  });

  it('no presta ítems ajenos ni inexistentes', async () => {
    const f = fixture();
    for (const userId of [BOB, ADA]) {
      const itemId = userId === BOB ? ITEM : '00000000-0000-7000-8000-00000000a999';
      const r = await f.lend.execute({ userId, itemId, borrower: 'Marta' });
      expect(!r.ok && r.error.code).toBe('item_not_found');
    }
  });

  it('no presta dos veces el mismo ítem, pero sí tras devolverlo', async () => {
    const f = fixture();
    const first = await f.lend.execute({ userId: ADA, itemId: ITEM, borrower: 'Marta' });
    const second = await f.lend.execute({ userId: ADA, itemId: ITEM, borrower: 'Luis' });
    expect(!second.ok && second.error.code).toBe('item_already_lent');
    if (!first.ok) throw new Error('setup');
    await f.giveBack.execute({ userId: ADA, loanId: first.value.id });
    expect((await f.lend.execute({ userId: ADA, itemId: ITEM, borrower: 'Luis' })).ok).toBe(true);
  });

  it('valida los datos', async () => {
    const f = fixture();
    const r = await f.lend.execute({ userId: ADA, itemId: ITEM, borrower: ' ' });
    expect(r.ok).toBe(false);
  });
});

describe('ReturnLoan / ListLoans', () => {
  it('devuelve solo lo propio, una vez, y pasa al historial', async () => {
    const f = fixture();
    const lent = await f.lend.execute({ userId: ADA, itemId: ITEM, borrower: 'Marta' });
    if (!lent.ok) throw new Error('setup');
    const stranger = await f.giveBack.execute({ userId: BOB, loanId: lent.value.id });
    expect(!stranger.ok && stranger.error.code).toBe('loan_not_found');
    expect((await f.giveBack.execute({ userId: ADA, loanId: lent.value.id })).ok).toBe(true);
    const again = await f.giveBack.execute({ userId: ADA, loanId: lent.value.id });
    expect(!again.ok && again.error.code).toBe('loan_already_returned');
    expect(await f.list.execute({ userId: ADA, status: 'active' })).toEqual([]);
    expect((await f.list.execute({ userId: ADA, status: 'returned' })).length).toBe(1);
  });

  it('marca los vencidos', async () => {
    const f = fixture();
    await f.lend.execute({ userId: ADA, itemId: ITEM, borrower: 'Marta', dueDate: '2026-06-11' });
    expect((await f.list.execute({ userId: ADA, status: 'active' }))[0]?.overdue).toBe(false);
    f.clock.advance(new Date('2026-06-12T08:00:00.000Z').getTime() - NOW.getTime());
    expect((await f.list.execute({ userId: ADA, status: 'active' }))[0]?.overdue).toBe(true);
  });
});

describe('RemindOverdueLoans', () => {
  it('avisa una sola vez de cada préstamo vencido', async () => {
    const f = fixture();
    const lent = await f.lend.execute({
      userId: ADA,
      itemId: ITEM,
      borrower: 'Marta',
      dueDate: '2026-06-11',
    });
    if (!lent.ok) throw new Error('setup');
    expect(await f.remind.execute()).toBe(0);
    f.clock.advance(new Date('2026-06-12T08:00:00.000Z').getTime() - NOW.getTime());
    expect(await f.remind.execute()).toBe(1);
    expect(f.events.published).toEqual([
      {
        type: 'LoanOverdue',
        occurredAt: new Date('2026-06-12T08:00:00.000Z'),
        loanId: lent.value.id,
        ownerId: ADA,
        ownerHandle: 'ada',
        ownerDisplayName: 'Ada',
        itemId: ITEM,
        itemTitle: 'Chrono Trigger',
      },
    ]);
    expect(await f.remind.execute()).toBe(0);
  });

  it('no avisa de lo devuelto, y anota el aviso aunque la persona ya no exista', async () => {
    const f = fixture({ find: () => Promise.resolve(null) });
    await f.lend.execute({ userId: ADA, itemId: ITEM, borrower: 'Marta', dueDate: '2026-06-11' });
    f.clock.advance(new Date('2026-06-12T08:00:00.000Z').getTime() - NOW.getTime());
    expect(await f.remind.execute()).toBe(0);
    expect(f.events.published).toEqual([]);
    expect(await f.loans.findToRemind('2026-06-12', 10)).toEqual([]);
  });
});
