import { RecordingEventPublisher } from '../../../shared-kernel/testing/recording-event-publisher.js';
import { FixedClock } from '../../../shared-kernel/testing/fixed-clock.js';
import { InMemoryRateLimiter } from '../../../shared-kernel/testing/in-memory-rate-limiter.js';
import { SequentialIdGenerator } from '../../../shared-kernel/testing/sequential-id-generator.js';
import { Ad } from '../domain/ad.js';
import { InMemoryAdRepository } from '../testing/in-memory-ad-repository.js';
import {
  CloseAd,
  CreateAd,
  DeleteAd,
  ESTABLISHED_ADS_PER_DAY,
  GetAd,
  ListAds,
  ListMyAds,
  MAX_OPEN_ADS,
  NEW_ACCOUNT_ADS_PER_DAY,
} from './board-use-cases.js';
import type { Catalog, Directory, PersonRef } from './ports/directory.js';

const ADA = 'user-ada';
const BOB = 'user-bob';
const NOW = new Date('2026-06-01T10:00:00.000Z');
const ENTRY = '01940000-0000-7000-8000-00000000e001';

const person = (userId: string, since = new Date('2026-01-01T00:00:00.000Z')): PersonRef => ({
  userId,
  handle: userId.replace('user-', ''),
  displayName: null,
  since,
});

function fixture(people = [person(ADA), person(BOB)]) {
  const ads = new InMemoryAdRepository();
  const directory: Directory = {
    find: (ids) => Promise.resolve(people.filter((p) => ids.includes(p.userId))),
  };
  const catalog: Catalog = { exists: (id) => Promise.resolve(id === ENTRY) };
  const clock = new FixedClock(NOW);
  const events = new RecordingEventPublisher();
  const limiter = new InMemoryRateLimiter(clock);
  return {
    ads,
    events,
    clock,
    create: new CreateAd(
      ads,
      directory,
      catalog,
      limiter,
      new SequentialIdGenerator('ad'),
      clock,
      events,
    ),
    list: new ListAds(ads, directory, clock),
    get: new GetAd(ads, directory, clock),
    mine: new ListMyAds(ads, directory),
    close: new CloseAd(ads, directory, clock),
    remove: new DeleteAd(ads),
  };
}
type Fixture = ReturnType<typeof fixture>;

const code = (r: { ok: boolean; error?: { code: string } }) =>
  r.ok ? 'ok' : (r.error?.code ?? '?');
const publish = async (f: Fixture, userId = ADA, over: object = {}) => {
  const r = await f.create.execute({ userId, type: 'sell', title: 'Chrono Trigger', ...over });
  if (!r.ok) throw new Error(`setup: ${r.error.code}`);
  return r.value.ad.id;
};

describe('publicar anuncios', () => {
  it('publica con su dueño y lo ve el tablón', async () => {
    const f = fixture();
    const created = await f.create.execute({
      userId: ADA,
      type: 'buy',
      title: 'Earthbound',
      catalogEntryId: ENTRY,
    });
    expect(created.ok && created.value.owner.handle).toBe('ada');
    const page = await f.list.execute({ limit: 10 });
    expect(page.views.map((v) => v.ad.toProps().title)).toEqual(['Earthbound']);
  });

  it('anuncia que se ha publicado, con la ficha y el precio, y no si falla', async () => {
    const f = fixture();
    await f.create.execute({ userId: ADA, type: 'sell', title: '', catalogEntryId: ENTRY });
    expect(f.events.published).toEqual([]);
    const created = await f.create.execute({
      userId: ADA,
      type: 'sell',
      title: 'Earthbound',
      catalogEntryId: ENTRY,
      price: { amountMinor: 4500, currency: 'EUR' },
    });
    expect(f.events.published).toEqual([
      {
        type: 'AdPublished',
        occurredAt: NOW,
        adId: created.ok ? created.value.ad.id : '',
        ownerId: ADA,
        ownerHandle: 'ada',
        ownerDisplayName: null,
        adType: 'sell',
        title: 'Earthbound',
        catalogEntryId: ENTRY,
        priceMinor: 4500,
        currency: 'EUR',
      },
    ]);
  });

  it('exige perfil y una ficha de catálogo que exista', async () => {
    const f = fixture([person(BOB)]);
    expect(code(await f.create.execute({ userId: ADA, type: 'sell', title: 'X' }))).toBe(
      'profile_required',
    );
    const g = fixture();
    expect(
      code(
        await g.create.execute({
          userId: ADA,
          type: 'sell',
          title: 'X',
          catalogEntryId: '01940000-0000-7000-8000-00000000e999',
        }),
      ),
    ).toBe('validation_failed');
  });

  it('limita los anuncios diarios más en cuentas nuevas', async () => {
    const f = fixture([person(ADA, new Date('2026-05-30T00:00:00.000Z')), person(BOB)]);
    for (let i = 0; i < NEW_ACCOUNT_ADS_PER_DAY; i++) await publish(f);
    expect(code(await f.create.execute({ userId: ADA, type: 'sell', title: 'X' }))).toBe(
      'too_many_requests',
    );
    const g = fixture();
    for (let i = 0; i < ESTABLISHED_ADS_PER_DAY; i++) await publish(g);
    expect(code(await g.create.execute({ userId: ADA, type: 'sell', title: 'X' }))).toBe(
      'too_many_requests',
    );
  });

  it('limita los anuncios abiertos a la vez', async () => {
    const f = fixture();
    for (let i = 0; i < MAX_OPEN_ADS; i++) {
      const ad = Ad.create({
        id: `00000000-0000-7000-8000-00000000d${String(i).padStart(3, '0')}`,
        ownerId: ADA,
        type: 'sell',
        title: `A${String(i)}`,
        now: NOW,
      });
      if (!ad.ok) throw new Error('setup');
      await f.ads.insert(ad.value);
    }
    expect(code(await f.create.execute({ userId: ADA, type: 'sell', title: 'Uno más' }))).toBe(
      'too_many_open_ads',
    );
    expect(code(await f.create.execute({ userId: BOB, type: 'sell', title: 'De Bob' }))).toBe('ok');
  });
});

describe('consultar y cerrar', () => {
  it('el tablón oculta lo cerrado y lo caducado, pero mis anuncios lo enseñan', async () => {
    const f = fixture();
    const id = await publish(f);
    await publish(f, ADA, { title: 'Otro' });
    await f.close.execute({ userId: ADA, adId: id });
    expect((await f.list.execute({ limit: 10 })).views).toHaveLength(1);
    expect((await f.mine.execute({ userId: ADA, limit: 10 })).views).toHaveLength(2);
    expect(code(await f.get.execute({ adId: id }))).toBe('ad_not_found');
    expect(code(await f.get.execute({ adId: id, userId: ADA }))).toBe('ok');
    f.clock.advance(61 * 24 * 60 * 60 * 1000);
    expect((await f.list.execute({ limit: 10 })).views).toEqual([]);
  });

  it('solo quien lo publicó cierra o borra un anuncio; el resto ve un 404', async () => {
    const f = fixture();
    const id = await publish(f);
    expect(code(await f.close.execute({ userId: BOB, adId: id }))).toBe('ad_not_found');
    expect(code(await f.remove.execute({ userId: BOB, adId: id }))).toBe('ad_not_found');
    expect(code(await f.close.execute({ userId: ADA, adId: id }))).toBe('ok');
    expect(code(await f.close.execute({ userId: ADA, adId: id }))).toBe('ok');
    expect(code(await f.remove.execute({ userId: ADA, adId: id }))).toBe('ok');
    expect(code(await f.get.execute({ adId: id, userId: ADA }))).toBe('ad_not_found');
  });
});
