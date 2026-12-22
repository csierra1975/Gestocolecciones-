import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import {
  aCollection,
  anItem,
  API,
  backend,
  COLLECTION_ID,
  collectionsTestingProviders,
  CUSTOM_FIELDS,
  flushCollectionContext,
  ITEM_ID,
  problem,
} from './collections.testing';
import { ItemDetailPage } from './item-detail.page';

const ITEM_URL = `${API}/collections/${COLLECTION_ID}/items/${ITEM_ID}`;

async function setup() {
  await render(ItemDetailPage, {
    imports: [provideTestingI18n()],
    providers: collectionsTestingProviders(),
    inputs: { collectionId: COLLECTION_ID, itemId: ITEM_ID },
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  return { http: backend(), navigate };
}

describe('ItemDetailPage', () => {
  it('muestra la ficha con los campos del tipo traducidos, la conservación y la compra', async () => {
    const { http } = await setup();
    http.expectOne(ITEM_URL).flush(
      anItem({
        attributes: {
          platform: '01940000-0000-7000-8000-000000000202',
          format: 'physical',
          hasManual: true,
        },
        condition: {
          grade: 'good',
          components: [{ component: 'box', grade: 'fair' }],
          defects: [{ defect: 'sun_fade' }],
        },
        purchasePrice: { amountMinor: 2550, currency: 'EUR' },
        acquiredAt: '2024-03-01',
        tags: ['favorito', 'platinum'],
      }),
    );
    await flushCollectionContext(http);

    expect(await screen.findByRole('heading', { name: 'Shadow of the Colossus' })).toBeTruthy();
    expect(screen.getByText('Juego')).toBeTruthy();
    expect(screen.getByText('PlayStation 2')).toBeTruthy();
    expect(screen.getByText('Físico')).toBeTruthy();
    expect(screen.getByText('Sí')).toBeTruthy();
    expect(screen.getByText('Bueno')).toBeTruthy();
    expect(screen.getByText('Aceptable')).toBeTruthy();
    expect(screen.getByText(/25,50\s€/)).toBeTruthy();
    expect(screen.getByText('favorito, platinum')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Editar' }).getAttribute('href')).toBe(
      `/collections/${COLLECTION_ID}/items/${ITEM_ID}/edit`,
    );
  });

  it('en una carta no pide ni enseña su valor de mercado', async () => {
    const { http } = await setup();
    http.expectOne(ITEM_URL).flush(anItem({ kind: 'card', attributes: {}, platformId: null }));
    await flushCollectionContext(http, aCollection({ typeId: 'magic_cards' }));

    expect(await screen.findByText('Carta')).toBeTruthy();
    expect(http.match((request) => request.url.endsWith('/market-value'))).toEqual([]);
  });

  it('muestra los campos propios que la colección define, con etiquetas literales', async () => {
    const { http } = await setup();
    http.expectOne(ITEM_URL).flush(
      anItem({
        customValues: { cf_hours001: 1200, cf_shelf001: 'o_down0001', cf_gone0001: 'x' },
      }),
    );
    await flushCollectionContext(http, aCollection({ customFields: CUSTOM_FIELDS }));

    const section = await screen.findByRole('heading', { name: 'Campos propios' });
    const list = within(section.parentElement as HTMLElement);
    expect(list.getByText('Horas')).toBeTruthy();
    expect(list.getByText('1200')).toBeTruthy();
    expect(list.getByText('Balda')).toBeTruthy();
    expect(list.getByText('Abajo')).toBeTruthy();
    expect(screen.queryByText('x')).toBeNull();
  });

  it('si el ítem no existe o es de otra persona, muestra el aviso sin reintentar', async () => {
    const { http } = await setup();
    http
      .expectOne(ITEM_URL)
      .flush(problem(404, 'item_not_found'), { status: 404, statusText: 'Not Found' });
    await flushCollectionContext(http);

    expect(await screen.findByText('Este ítem no existe o no es tuyo.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Reintentar' })).toBeNull();
  });

  it('borra el ítem tras confirmarlo y vuelve a la colección', async () => {
    const user = userEvent.setup();
    const { http, navigate } = await setup();
    http.expectOne(ITEM_URL).flush(anItem());
    await flushCollectionContext(http);

    await user.click(await screen.findByRole('button', { name: 'Borrar' }));
    const dialog = (await screen.findAllByRole('alertdialog', { hidden: true })).at(-1);
    if (!dialog) throw new Error('Falta el diálogo de confirmación');
    await user.click(within(dialog).getByRole('button', { name: 'Borrar', hidden: true }));

    const request = http.expectOne(ITEM_URL);
    expect(request.request.method).toBe('DELETE');
    request.flush(null, { status: 204, statusText: 'No Content' });
    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith(['/collections', COLLECTION_ID]);
    });
  });

  it('si el ítem viene del catálogo muestra la ficha del juego y cita al proveedor', async () => {
    const entryId = '0194a000-0000-7000-8000-0000000e0001';
    const { http } = await setup();
    http.expectOne(ITEM_URL).flush(anItem({ catalogEntryId: entryId, source: 'igdb' }));
    await flushCollectionContext(http);
    const entryRequest = await vi.waitFor(() =>
      http.expectOne(`${API}/catalog/entries/${entryId}`),
    );
    entryRequest.flush({
      id: entryId,
      kind: 'game',
      title: 'Shadow of the Colossus',
      coverUrl: 'https://images.igdb.com/igdb/image/upload/t_cover_big/co1.jpg',
      summary: 'Dieciséis colosos.',
      releaseDate: '2005-10-18',
      genres: ['Aventura'],
      developers: ['Team Ico'],
      publishers: [],
      originalTitle: null,
      runtimeMinutes: null,
      directors: [],
      cast: [],
      facts: { genres: ['Aventura'], developers: ['Team Ico'], publishers: [] },
      sources: [{ provider: 'igdb', url: 'https://www.igdb.com/games/shadow-of-the-colossus' }],
      fetchedAt: '2026-12-14T10:00:00.000Z',
    });

    const work = await screen.findByRole('region', { name: 'Sobre el juego' });
    expect(within(work).getByText('Team Ico')).toBeTruthy();
    expect(within(work).getByText('18 de octubre de 2005')).toBeTruthy();
    expect(within(work).getByText('Dieciséis colosos.')).toBeTruthy();
    expect(within(work).getByRole('link', { name: 'Datos de IGDB' }).getAttribute('href')).toBe(
      'https://www.igdb.com/games/shadow-of-the-colossus',
    );
  });

  it('si la ficha del catálogo no carga, el ítem se ve igual', async () => {
    const entryId = '0194a000-0000-7000-8000-0000000e0001';
    const { http } = await setup();
    http.expectOne(ITEM_URL).flush(anItem({ catalogEntryId: entryId, source: 'igdb' }));
    await flushCollectionContext(http);
    const entryRequest = await vi.waitFor(() =>
      http.expectOne(`${API}/catalog/entries/${entryId}`),
    );
    entryRequest.flush(problem(404, 'catalog_entry_not_found'), {
      status: 404,
      statusText: 'Not Found',
    });

    expect(await screen.findByRole('heading', { name: 'Shadow of the Colossus' })).toBeTruthy();
    expect(screen.queryByRole('region', { name: 'Sobre el juego' })).toBeNull();
  });

  it('un ítem dado de alta a mano no pide ficha al catálogo', async () => {
    const { http } = await setup();
    http.expectOne(ITEM_URL).flush(anItem());
    await flushCollectionContext(http);
    await screen.findByRole('heading', { name: 'Shadow of the Colossus' });
    http.expectNone((req) => req.url.startsWith(`${API}/catalog/`));
  });
});
