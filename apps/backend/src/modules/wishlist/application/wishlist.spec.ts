import { describe, expect, it } from 'vitest';
import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { RecordingEventPublisher } from '../../../shared-kernel/testing/recording-event-publisher.js';
import { SequentialIdGenerator } from '../../../shared-kernel/testing/sequential-id-generator.js';
import { InMemoryWishRepository } from '../testing/in-memory-wish-repository.js';
import type { Catalog } from './ports/catalog.js';
import {
  AddWish,
  ListWishes,
  MatchPublishedAd,
  MAX_WISHES,
  RemoveWish,
} from './wishlist-use-cases.js';

const ADA = '00000000-0000-7000-8000-000000000001';
const BOB = '00000000-0000-7000-8000-000000000002';
const ENTRY = '00000000-0000-7000-8000-00000000e001';
const AD = '00000000-0000-7000-8000-00000000d001';
const NOW = new Date('2026-06-01T10:00:00.000Z');

function fixture() {
  const wishes = new InMemoryWishRepository();
  const clock = new FixedClock(NOW);
  const events = new RecordingEventPublisher();
  const catalog: Catalog = { exists: (id) => Promise.resolve(id === ENTRY) };
  return {
    wishes,
    events,
    add: new AddWish(wishes, catalog, new SequentialIdGenerator('w'), clock),
    list: new ListWishes(wishes),
    remove: new RemoveWish(wishes),
    match: new MatchPublishedAd(wishes, events, clock),
  };
}

const published = (over: Record<string, unknown> = {}) => ({
  type: 'AdPublished',
  occurredAt: NOW,
  adId: AD,
  ownerId: BOB,
  ownerHandle: 'bob',
  ownerDisplayName: null,
  adType: 'sell',
  title: 'Chrono Trigger PAL',
  catalogEntryId: ENTRY,
  priceMinor: 4000,
  currency: 'EUR',
  ...over,
});

describe('AddWish / ListWishes / RemoveWish', () => {
  it('añade, lista lo propio y quita solo lo propio', async () => {
    const f = fixture();
    const added = await f.add.execute({
      userId: ADA,
      title: 'Chrono Trigger',
      catalogEntryId: ENTRY,
    });
    expect(added.ok).toBe(true);
    await f.add.execute({ userId: BOB, title: 'Earthbound' });
    expect((await f.list.execute({ userId: ADA })).map((w) => w.toProps().title)).toEqual([
      'Chrono Trigger',
    ]);
    const id = added.ok ? added.value.id : '';
    const foreign = await f.remove.execute({ userId: BOB, wishId: id });
    expect(!foreign.ok && foreign.error.code).toBe('wish_not_found');
    expect((await f.remove.execute({ userId: ADA, wishId: id })).ok).toBe(true);
    expect(await f.list.execute({ userId: ADA })).toEqual([]);
  });

  it('exige una ficha de catálogo que exista', async () => {
    const result = await fixture().add.execute({
      userId: ADA,
      title: 'X',
      catalogEntryId: '00000000-0000-7000-8000-00000000ffff',
    });
    expect(!result.ok && result.error.code).toBe('validation_failed');
  });

  it('limita los deseos por persona', async () => {
    const f = fixture();
    for (let i = 0; i < MAX_WISHES; i += 1)
      await f.add.execute({ userId: ADA, title: `D${String(i)}` });
    const result = await f.add.execute({ userId: ADA, title: 'uno más' });
    expect(!result.ok && result.error.code).toBe('too_many_wishes');
  });
});

describe('MatchPublishedAd', () => {
  it('avisa una vez por persona que lo buscaba, con el vendedor y el anuncio', async () => {
    const f = fixture();
    await f.add.execute({ userId: ADA, title: 'CT', catalogEntryId: ENTRY });
    await f.add.execute({ userId: ADA, title: 'CT otra vez', catalogEntryId: ENTRY });
    expect(await f.match.execute(published())).toBe(1);
    expect(f.events.published).toEqual([
      {
        type: 'WishlistMatched',
        occurredAt: NOW,
        wisherId: ADA,
        adId: AD,
        adTitle: 'Chrono Trigger PAL',
        sellerId: BOB,
        sellerHandle: 'bob',
        sellerDisplayName: null,
      },
    ]);
  });

  it('no avisa de los anuncios propios, de compras, de otras fichas ni si pasa del máximo', async () => {
    const f = fixture();
    await f.add.execute({
      userId: ADA,
      title: 'CT',
      catalogEntryId: ENTRY,
      maxPrice: { amountMinor: 3000, currency: 'EUR' },
    });
    expect(await f.match.execute(published({ ownerId: ADA }))).toBe(0);
    expect(await f.match.execute(published({ adType: 'buy' }))).toBe(0);
    expect(await f.match.execute(published({ catalogEntryId: null }))).toBe(0);
    expect(await f.match.execute(published({ priceMinor: 4000 }))).toBe(0);
    expect(f.events.published).toEqual([]);
    expect(await f.match.execute(published({ priceMinor: 3000 }))).toBe(1);
  });

  it('ignora eventos mal formados', async () => {
    const f = fixture();
    await f.add.execute({ userId: ADA, title: 'CT', catalogEntryId: ENTRY });
    expect(await f.match.execute({ type: 'AdPublished' })).toBe(0);
    expect(await f.match.execute(published({ adId: 'no-uuid' }))).toBe(0);
  });
});
