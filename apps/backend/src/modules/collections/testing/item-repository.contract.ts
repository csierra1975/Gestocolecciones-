import type { ItemReader } from '../application/ports/item-reader.js';
import type { ItemRepository } from '../application/ports/item-repository.js';
import { Money } from '../../../shared-kernel/domain/money.js';
import {
  and,
  attributeContains,
  customValueContains,
  inCollection,
  notHidden,
  ofKind,
  onPlatform,
  ownedBy,
  titleMatches,
  withStatus,
  type ItemCursor,
  type ItemSpec,
} from '../domain/item-specification.js';
import { anItem, PS2_ID } from './item.builder.js';

export const CONTRACT_ADA = '00000000-0000-7000-8000-000000000001';
export const CONTRACT_BOB = '00000000-0000-7000-8000-000000000002';
/** Colecciones que deben existir: la primera de ADA y la segunda de BOB. */
export const CONTRACT_COLLECTIONS = [
  '00000000-0000-7000-8000-00000000c001',
  '00000000-0000-7000-8000-00000000c002',
] as const;

const LATER = new Date('2026-06-01T00:00:00.000Z');

/** Contrato de ItemRepository, para el fake y el adaptador de PostgreSQL. */
export function itemRepositoryContract(name: string, setup: () => Promise<ItemRepository>) {
  describe(`ItemRepository (${name})`, () => {
    let repo: ItemRepository;
    const [adaCollection, bobCollection] = CONTRACT_COLLECTIONS;

    beforeEach(async () => {
      repo = await setup();
    });

    it('guarda un ítem completo y lo lee igual', async () => {
      const price = Money.of(2995, 'JPY');
      if (!price.ok) throw new Error('setup');
      const item = anItem()
        .inCollection(adaCollection)
        .ownedBy(CONTRACT_ADA)
        .with({
          description: 'Con manual',
          status: 'lent',
          quantity: 2,
          acquiredAt: '2024-02-29',
          tags: ['rpg', 'joya'],
          purchasePrice: price.value,
          purchasePlace: 'Akihabara',
          customValues: { cf_hours001: 40, cf_state001: 'o_done0001' },
          condition: {
            grade: 'very_good',
            components: [{ component: 'box', grade: 'good' }],
            defects: [{ defect: 'sun_fade', component: 'box' }],
          },
        })
        .build();
      await repo.insert(item);
      const found = await repo.findOwned(adaCollection, item.id, CONTRACT_ADA);
      expect(found?.toProps()).toEqual(item.toProps());
    });

    it('no devuelve ítems de otra colección ni de otro usuario', async () => {
      const item = anItem().inCollection(adaCollection).ownedBy(CONTRACT_ADA).build();
      await repo.insert(item);
      expect(await repo.findOwned(adaCollection, item.id, CONTRACT_BOB)).toBeNull();
      expect(await repo.findOwned(bobCollection, item.id, CONTRACT_ADA)).toBeNull();
    });

    describe('reservas de acuerdos (ADR 074)', () => {
      const AGREEMENT = '00000000-0000-7000-8000-00000000a001';
      const OTHER = '00000000-0000-7000-8000-00000000a002';

      it('reserva un ítem propio en propiedad, una sola vez, y suma versión', async () => {
        const item = anItem().inCollection(adaCollection).ownedBy(CONTRACT_ADA).build();
        await repo.insert(item);
        expect(await repo.reserve(item.id, CONTRACT_BOB, AGREEMENT, LATER)).toBe(false);
        expect(await repo.reserve(item.id, CONTRACT_ADA, AGREEMENT, LATER)).toBe(true);
        expect(await repo.reserve(item.id, CONTRACT_ADA, OTHER, LATER)).toBe(false);
        const p = (await repo.findById(item.id))?.toProps();
        expect(p?.lockedBy).toBe(AGREEMENT);
        expect(p?.version).toBe(item.version + 1);
        expect(await repo.hasReserved(adaCollection)).toBe(true);
      });

      it('no reserva lo que no está en propiedad', async () => {
        const item = anItem()
          .inCollection(adaCollection)
          .ownedBy(CONTRACT_ADA)
          .with({ status: 'sold' })
          .build();
        await repo.insert(item);
        expect(await repo.reserve(item.id, CONTRACT_ADA, AGREEMENT, LATER)).toBe(false);
      });

      it('una edición con la versión anterior a la reserva no se guarda ni la borra', async () => {
        const item = anItem().inCollection(adaCollection).ownedBy(CONTRACT_ADA).build();
        await repo.insert(item);
        await repo.reserve(item.id, CONTRACT_ADA, AGREEMENT, LATER);
        const stale = anItem()
          .inCollection(adaCollection)
          .ownedBy(CONTRACT_ADA)
          .with({ ...item.toProps(), status: 'sold', version: item.version + 1 })
          .build();
        expect(await repo.update(stale)).toBe(false);
        const fresh = await repo.findById(item.id);
        if (!fresh) throw new Error('setup');
        const edited = anItem()
          .with({ ...fresh.toProps(), title: 'Otro', lockedBy: null, version: fresh.version + 1 })
          .build();
        expect(await repo.update(edited)).toBe(true);
        expect((await repo.findById(item.id))?.toProps().lockedBy).toBe(AGREEMENT);
      });

      it('no borra un ítem reservado', async () => {
        const item = anItem().inCollection(adaCollection).ownedBy(CONTRACT_ADA).build();
        await repo.insert(item);
        await repo.reserve(item.id, CONTRACT_ADA, AGREEMENT, LATER);
        expect(await repo.deleteOwned(adaCollection, item.id, CONTRACT_ADA)).toBe(false);
        expect(await repo.findById(item.id)).not.toBeNull();
      });

      it('libera solo la reserva de ese acuerdo', async () => {
        const item = anItem().inCollection(adaCollection).ownedBy(CONTRACT_ADA).build();
        await repo.insert(item);
        await repo.reserve(item.id, CONTRACT_ADA, AGREEMENT, LATER);
        expect(await repo.release(item.id, OTHER, LATER)).toBe(false);
        expect(await repo.release(item.id, AGREEMENT, LATER)).toBe(true);
        expect(await repo.release(item.id, AGREEMENT, LATER)).toBe(false);
        expect((await repo.findById(item.id))?.toProps().lockedBy).toBeNull();
        expect(await repo.hasReserved(adaCollection)).toBe(false);
      });

      it('entrega el ítem reservado: vendido y libre', async () => {
        const item = anItem().inCollection(adaCollection).ownedBy(CONTRACT_ADA).build();
        await repo.insert(item);
        expect(await repo.handOver(item.id, AGREEMENT, LATER)).toBe(false);
        await repo.reserve(item.id, CONTRACT_ADA, AGREEMENT, LATER);
        expect(await repo.handOver(item.id, OTHER, LATER)).toBe(false);
        expect(await repo.handOver(item.id, AGREEMENT, LATER)).toBe(true);
        const p = (await repo.findById(item.id))?.toProps();
        expect(p?.status).toBe('sold');
        expect(p?.lockedBy).toBeNull();
      });

      it('dos reservas simultáneas del mismo ítem: solo una gana', async () => {
        const item = anItem().inCollection(adaCollection).ownedBy(CONTRACT_ADA).build();
        await repo.insert(item);
        const results = await Promise.all([
          repo.reserve(item.id, CONTRACT_ADA, AGREEMENT, LATER),
          repo.reserve(item.id, CONTRACT_ADA, OTHER, LATER),
        ]);
        expect(results.filter(Boolean)).toHaveLength(1);
      });
    });

    it('encuentra un ítem por su id sea de quien sea', async () => {
      const item = anItem().inCollection(adaCollection).ownedBy(CONTRACT_ADA).build();
      await repo.insert(item);
      expect((await repo.findById(item.id))?.toProps()).toEqual(item.toProps());
      expect(await repo.findById('00000000-0000-7000-8000-0000000affff')).toBeNull();
    });

    it('actualiza con bloqueo optimista', async () => {
      const item = anItem().inCollection(adaCollection).ownedBy(CONTRACT_ADA).build();
      await repo.insert(item);
      const context = {
        platformId: item.platformId,
        conditionCatalog: { grades: [], components: [], defects: [] },
      };
      const edited = item.edit({ ...item.details(), title: 'FFX' }, context, LATER);
      if (!edited.ok) throw new Error('setup');
      expect(await repo.update(edited.value)).toBe(true);
      expect((await repo.findOwned(adaCollection, item.id, CONTRACT_ADA))?.toProps()).toEqual(
        edited.value.toProps(),
      );
      const stale = item.edit({ ...item.details(), title: 'Otro' }, context, LATER);
      if (!stale.ok) throw new Error('setup');
      expect(await repo.update(stale.value)).toBe(false);
    });

    it('borra solo ítems propios de la colección indicada', async () => {
      const item = anItem().inCollection(adaCollection).ownedBy(CONTRACT_ADA).build();
      await repo.insert(item);
      expect(await repo.deleteOwned(adaCollection, item.id, CONTRACT_BOB)).toBe(false);
      expect(await repo.deleteOwned(bobCollection, item.id, CONTRACT_ADA)).toBe(false);
      expect(await repo.deleteOwned(adaCollection, item.id, CONTRACT_ADA)).toBe(true);
      expect(await repo.findOwned(adaCollection, item.id, CONTRACT_ADA)).toBeNull();
    });
  });
}

/** Contrato del listado (ItemReader) sobre el mismo almacenamiento que ItemRepository. */
export function itemReaderContract(
  name: string,
  setup: () => Promise<{ repo: ItemRepository; reader: ItemReader }>,
) {
  describe(`ItemReader (${name})`, () => {
    const [adaCollection, bobCollection] = CONTRACT_COLLECTIONS;
    const SWITCH_ID = '01940000-0000-7000-8000-000000000307';
    let reader: ItemReader;
    let ctx: { repo: ItemRepository; reader: ItemReader };
    const base = and(ownedBy(CONTRACT_ADA), inCollection(adaCollection));
    const byDate = { field: 'createdAt', direction: 'desc' } as const;
    const ids = async (spec: ItemSpec) =>
      (await reader.list(spec, { sort: byDate, limit: 50 })).items.map((i) => i.id);

    beforeEach(async () => {
      ctx = await setup();
      reader = ctx.reader;
      const day = (n: number) => new Date(Date.UTC(2026, 0, n));
      const seeds = [
        anItem()
          .withId(itemId(1))
          .titled('Final Fantasy X')
          .with({
            createdAt: day(1),
            updatedAt: day(1),
            attributes: {
              platform: PS2_ID,
              format: 'physical',
              region: 'pal',
              languages: ['es', 'en'],
            },
          }),
        anItem()
          .withId(itemId(2))
          .titled('Pokémon Rojo')
          .with({
            createdAt: day(2),
            updatedAt: day(2),
            status: 'wishlist',
            attributes: { platform: PS2_ID, format: 'digital', languages: ['ja'] },
          }),
        anItem()
          .withId(itemId(3))
          .titled('Zelda: Tears of the Kingdom')
          .with({
            createdAt: day(3),
            updatedAt: day(3),
            platformId: SWITCH_ID,
            attributes: { platform: SWITCH_ID, format: 'physical', region: 'pal' },
            customValues: { cf_hours001: 40, cf_tags0001: ['o_fav00001', 'o_new00001'] },
          }),
        anItem()
          .withId(itemId(4))
          .titled('PlayStation 2 Slim')
          .with({
            kind: 'hardware',
            createdAt: day(4),
            updatedAt: day(4),
            attributes: { platform: PS2_ID, modded: true },
            customValues: { cf_hours001: 3, cf_tags0001: ['o_fav00001'], region: 'pal' },
          }),
      ];
      for (const seed of seeds) {
        await ctx.repo.insert(seed.inCollection(adaCollection).ownedBy(CONTRACT_ADA).build());
      }
      await ctx.repo.insert(
        anItem().withId(itemId(9)).inCollection(bobCollection).ownedBy(CONTRACT_BOB).build(),
      );
    });

    it('las vistas públicas no ven los ítems ocultos', async () => {
      // El ítem 2 se oculta: deja de verse en el listado, en el detalle y en los contadores.
      const second = await ctx.repo.findOwned(adaCollection, itemId(2), CONTRACT_ADA);
      if (!second) throw new Error('setup');
      const hidden = second.edit(
        { ...second.details(), hidden: true },
        {
          conditionCatalog: { grades: [], components: [], defects: [] },
          platformId: second.platformId,
        },
        LATER,
      );
      if (!hidden.ok) throw new Error('setup');
      await ctx.repo.update(hidden.value);

      expect(await ids(and(inCollection(adaCollection), notHidden()))).toEqual([
        itemId(4),
        itemId(3),
        itemId(1),
      ]);
      expect(await reader.findVisible(adaCollection, itemId(2))).toBeNull();
      expect((await reader.findVisible(adaCollection, itemId(1)))?.id).toBe(itemId(1));
      expect(await reader.findVisible(bobCollection, itemId(1))).toBeNull();
      expect(
        await reader.countVisible([
          adaCollection,
          bobCollection,
          '00000000-0000-7000-8000-00000000c009',
        ]),
      ).toEqual(
        new Map([
          [adaCollection, 3],
          [bobCollection, 1],
        ]),
      );
      expect(await reader.countVisible([])).toEqual(new Map());
      // El ítem 2 está en la lista de deseos: no cuenta como catalogado.
      expect(await reader.countCatalogued(CONTRACT_ADA)).toBe(3);
      expect(await reader.countCatalogued(CONTRACT_BOB)).toBe(1);
      const byIds = await reader.findVisibleByIds([itemId(1), itemId(2), itemId(9)]);
      expect(byIds.map((i) => i.id).sort()).toEqual([itemId(1), itemId(9)].sort());
      expect(await reader.findVisibleByIds([])).toEqual([]);
    });

    it('lista solo los ítems del usuario en la colección, del más reciente al más antiguo', async () => {
      expect(await ids(base)).toEqual([itemId(4), itemId(3), itemId(2), itemId(1)]);
      expect(await ids(and(ownedBy(CONTRACT_BOB), inCollection(adaCollection)))).toEqual([]);
    });

    it('combina filtros por clase, plataforma, estado y título sin acentos', async () => {
      expect(await ids(and(base, ofKind('hardware')))).toEqual([itemId(4)]);
      expect(await ids(and(base, onPlatform(SWITCH_ID)))).toEqual([itemId(3)]);
      expect(await ids(and(base, withStatus('wishlist')))).toEqual([itemId(2)]);
      expect(await ids(and(base, titleMatches('POKEMON')))).toEqual([itemId(2)]);
      expect(await ids(and(base, titleMatches('100%_')))).toEqual([]);
    });

    it('filtra por atributos JSONB: igualdad, booleanos y listas', async () => {
      expect(await ids(and(base, attributeContains('region', 'pal')))).toEqual([
        itemId(3),
        itemId(1),
      ]);
      expect(await ids(and(base, attributeContains('modded', true)))).toEqual([itemId(4)]);
      expect(await ids(and(base, attributeContains('languages', 'en')))).toEqual([itemId(1)]);
      expect(await ids(and(base, attributeContains('format', 'physical'), ofKind('game')))).toEqual(
        [itemId(3), itemId(1)],
      );
    });

    it('filtra por campos propios JSONB sin mezclarlos con los atributos', async () => {
      expect(await ids(and(base, customValueContains('cf_hours001', 40)))).toEqual([itemId(3)]);
      expect(await ids(and(base, customValueContains('cf_tags0001', 'o_fav00001')))).toEqual([
        itemId(4),
        itemId(3),
      ]);
      expect(await ids(and(base, customValueContains('region', 'pal')))).toEqual([itemId(4)]);
      expect(await ids(and(base, attributeContains('region', 'pal')))).toEqual([
        itemId(3),
        itemId(1),
      ]);
    });

    it('da el esquema de los ítems que cumplen los filtros, con su precio', async () => {
      const price = Money.of(1999, 'USD');
      if (!price.ok) throw new Error('setup');
      const priced = anItem()
        .withId(itemId(5))
        .inCollection(adaCollection)
        .ownedBy(CONTRACT_ADA)
        .titled('Ico')
        .with({ status: 'ordered', purchasePrice: price.value })
        .build();
      await ctx.repo.insert(priced);

      expect(await reader.outline(and(base, withStatus('ordered')))).toEqual([
        {
          id: itemId(5),
          title: 'Ico',
          status: 'ordered',
          platformId: PS2_ID,
          catalogEntryId: null,
          purchasePrice: { amountMinor: 1999, currency: 'USD' },
          createdAt: priced.toProps().createdAt,
          updatedAt: priced.toProps().updatedAt,
        },
      ]);
      const all = await reader.outline(base);
      expect(all.map((o) => o.id).sort()).toEqual([1, 2, 3, 4, 5].map(itemId));
      expect(all.find((o) => o.id === itemId(1))?.purchasePrice).toBeNull();
    });

    it('trae varios ítems por id, solo los que cumplen los filtros', async () => {
      const found = await reader.findMany(base, [itemId(1), itemId(3), itemId(9)]);
      expect(found.map((i) => i.id).sort()).toEqual([itemId(1), itemId(3)]);
      expect(await reader.findMany(base, [])).toEqual([]);
    });

    it('pagina por cursor sin saltos ni repeticiones, en cualquier orden', async () => {
      for (const sort of [
        { field: 'title', direction: 'asc' },
        { field: 'createdAt', direction: 'asc' },
        { field: 'updatedAt', direction: 'desc' },
      ] as const) {
        const seen: string[] = [];
        let after: ItemCursor | undefined;
        for (let guard = 0; guard < 10; guard++) {
          const page = await reader.list(base, { sort, limit: 3, ...(after ? { after } : {}) });
          seen.push(...page.items.map((i) => i.id));
          if (!page.next) break;
          after = page.next;
        }
        expect(seen).toHaveLength(4);
        expect(new Set(seen).size).toBe(4);
      }
      const byTitle = await reader.list(base, {
        sort: { field: 'title', direction: 'asc' },
        limit: 2,
      });
      expect(byTitle.items.map((i) => i.id)).toEqual([itemId(1), itemId(4)]);
      expect(byTitle.next).toEqual({ value: 'playstation 2 slim', id: itemId(4) });
    });
  });
}

const itemId = (n: number) => `00000000-0000-7000-8000-0000000a000${String(n)}`;

/** Ficha del catálogo que debe existir para el contrato de precios de compra. */
export const CONTRACT_ENTRY = '01940000-0000-7000-8000-00000000e001';

const sampleId = (n: number) => `00000000-0000-7000-8000-0000000a01${String(n).padStart(2, '0')}`;

/** Contrato de ItemReader.purchaseSamples. */
export function purchaseSamplesContract(
  name: string,
  setup: () => Promise<{ repo: ItemRepository; reader: ItemReader }>,
) {
  describe(`ItemReader.purchaseSamples (${name})`, () => {
    const [adaCollection, bobCollection] = CONTRACT_COLLECTIONS;
    const money = (amount: number, currency = 'EUR') => {
      const m = Money.of(amount, currency);
      if (!m.ok) throw new Error('setup');
      return m.value;
    };

    it('da lo pagado por ítems del catálogo desde una fecha, sin la lista de deseos', async () => {
      const { repo, reader } = await setup();
      const entry = { catalogEntryId: CONTRACT_ENTRY, platformId: PS2_ID };
      await repo.insert(
        anItem()
          .withId(sampleId(11))
          .inCollection(adaCollection)
          .ownedBy(CONTRACT_ADA)
          .with({ ...entry, purchasePrice: money(3000), acquiredAt: '2026-03-01' })
          .build(),
      );
      // Sin fecha de compra cuenta su alta.
      await repo.insert(
        anItem()
          .withId(sampleId(12))
          .inCollection(bobCollection)
          .ownedBy(CONTRACT_BOB)
          .with({
            ...entry,
            purchasePrice: money(5000, 'USD'),
            createdAt: new Date('2026-04-01T10:00:00Z'),
          })
          .build(),
      );
      // Fuera: antes de la fecha, en la lista de deseos, sin precio o sin ficha.
      const out = [
        { ...entry, purchasePrice: money(1000), acquiredAt: '2025-01-01' },
        { ...entry, purchasePrice: money(1000), status: 'wishlist' as const },
        { ...entry, purchasePrice: null },
        { purchasePrice: money(1000) },
      ];
      for (const [i, overrides] of out.entries()) {
        await repo.insert(
          anItem()
            .withId(sampleId(20 + i))
            .inCollection(adaCollection)
            .ownedBy(CONTRACT_ADA)
            .with({ createdAt: new Date('2026-04-01T10:00:00Z'), ...overrides })
            .build(),
        );
      }

      const samples = await reader.purchaseSamples('2026-01-01');
      expect([...samples].sort((a, b) => a.amountMinor - b.amountMinor)).toEqual([
        { ...entry, ownerId: CONTRACT_ADA, amountMinor: 3000, currency: 'EUR' },
        { ...entry, ownerId: CONTRACT_BOB, amountMinor: 5000, currency: 'USD' },
      ]);
      expect(await reader.purchaseSamples('2026-03-02')).toHaveLength(1);
    });
  });
}
