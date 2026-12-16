import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import type { CollectionStats } from '../../data-access/api/generated/models/collection-stats';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { CollectionStatsPage } from './collection-stats.page';
import {
  API,
  backend,
  COLLECTION_ID,
  collectionsTestingProviders,
  flushCollectionContext,
  problem,
  PS2,
} from './collections.testing';

const STATS_URL = `${API}/collections/${COLLECTION_ID}/stats`;

const months = (counts: number[]): CollectionStats['addedByMonth'] =>
  counts.map((count, i) => ({ month: `2026-${String(i + 1).padStart(2, '0')}`, count }));

const STATS: CollectionStats = {
  itemCount: 3,
  unitCount: 5,
  byStatus: [
    { key: 'owned', count: 2 },
    { key: 'sold', count: 1 },
  ],
  byKind: [{ key: 'game', count: 3 }],
  byPlatform: [
    { key: PS2, count: 2 },
    { key: null, count: 1 },
  ],
  byGrade: [{ key: 'good', count: 1 }],
  spent: [{ currency: 'EUR', amountMinor: 4200, items: 2 }],
  customMoney: [],
  addedByMonth: months([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 2]),
};

async function setup() {
  await render(CollectionStatsPage, {
    imports: [provideTestingI18n()],
    providers: collectionsTestingProviders(),
    inputs: { collectionId: COLLECTION_ID },
  });
  return backend();
}

describe('CollectionStatsPage', () => {
  it('muestra las cifras, los desgloses con su valor escrito y la tabla de altas', async () => {
    const http = await setup();
    http.expectOne(STATS_URL).flush(STATS);
    await flushCollectionContext(http);

    const summary = await screen.findByRole('list', { name: 'Resumen' });
    expect(within(summary).getByText('Ítems').nextSibling?.textContent).toBe('3');
    expect(within(summary).getByText('Unidades').nextSibling?.textContent).toBe('5');
    expect(within(summary).getByText('Gastado').nextSibling?.textContent).toMatch(/42,00\s€/u);

    const platforms = screen.getByRole('region', { name: 'Por plataforma' });
    const rows = within(platforms).getAllByRole('listitem');
    expect(rows.map((row) => row.textContent.replace(/\s+/gu, ' ').trim())).toEqual([
      'PlayStation 2: 2',
      'Sin plataforma: 1',
    ]);
    expect(screen.getByRole('region', { name: 'Por estado' }).textContent).toContain('Vendido');

    await userEvent.click(screen.getByText('Ver como tabla'));
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('row')).toHaveLength(13);
    http.expectOne(`${API}/collections/${COLLECTION_ID}/value-history`).flush({
      currency: 'EUR',
      heldItems: 3,
      cataloguedItems: 0,
      points: [],
    });
    expect(
      await screen.findByText(
        'Liga tus ítems a fichas del catálogo para estimar el valor de la colección.',
      ),
    ).toBeTruthy();
    http.verify();
  });

  it('sin ítems invita a añadir el primero', async () => {
    const http = await setup();
    http.expectOne(STATS_URL).flush({
      ...STATS,
      itemCount: 0,
      unitCount: 0,
      byStatus: [],
      byKind: [],
      byPlatform: [],
      byGrade: [],
      spent: [],
      addedByMonth: months(Array<number>(12).fill(0)),
    });
    await flushCollectionContext(http);

    expect(await screen.findByRole('link', { name: 'Añadir el primer ítem' })).toBeTruthy();
    expect(screen.queryByRole('list', { name: 'Resumen' })).toBeNull();
  });

  it('una colección que no existe muestra el error sin reintento', async () => {
    const http = await setup();
    http
      .expectOne(STATS_URL)
      .flush(problem(404, 'collection_not_found'), { status: 404, statusText: 'Not Found' });
    http
      .expectOne(`${API}/collections/${COLLECTION_ID}`)
      .flush(problem(404, 'collection_not_found'), {
        status: 404,
        statusText: 'Not Found',
      });
    http.expectOne(`${API}/platforms`).flush({ items: [] });

    expect(await screen.findAllByRole('alert')).not.toHaveLength(0);
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });
});
