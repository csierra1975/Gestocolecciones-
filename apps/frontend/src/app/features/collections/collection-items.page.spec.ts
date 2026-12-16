import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import type { TestRequest } from '@angular/common/http/testing';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { CollectionItemsPage } from './collection-items.page';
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
} from './collections.testing';
import { SEARCH_DEBOUNCE_MS } from './ui/item-filters.component';

const ITEMS_URL = `${API}/collections/${COLLECTION_ID}/items`;

async function setup(collection = aCollection({ description: 'Solo PAL' })) {
  await render(CollectionItemsPage, {
    imports: [provideTestingI18n()],
    providers: collectionsTestingProviders(),
    inputs: { collectionId: COLLECTION_ID },
  });
  const http = backend();
  await flushCollectionContext(http, collection);
  const nextItems = async (): Promise<TestRequest> =>
    vi.waitFor(() => http.expectOne((req) => req.url === ITEMS_URL));
  return { http, nextItems };
}

describe('CollectionItemsPage', () => {
  it('muestra la colección y sus ítems con plataforma, estado y conservación', async () => {
    const { nextItems } = await setup();
    const request = await nextItems();
    expect(request.request.params.get('limit')).toBe('24');
    request.flush({
      items: [anItem({ condition: { grade: 'very_good' }, quantity: 2 })],
      nextCursor: null,
    });

    expect(await screen.findByRole('heading', { name: 'Mis juegos' })).toBeTruthy();
    expect(screen.getByText('Solo PAL')).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Shadow of the Colossus' });
    expect(link.getAttribute('href')).toBe(`/collections/${COLLECTION_ID}/items/${ITEM_ID}`);
    expect(screen.getByText('PlayStation 2')).toBeTruthy();
    expect(screen.getByText('En la colección')).toBeTruthy();
    expect(screen.getByText('Muy bueno')).toBeTruthy();
    expect(screen.getByText('2 unidades')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cargar más' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Ver la página pública' })).toBeNull();
  });

  it('si la colección se comparte, lo indica y enlaza su página pública', async () => {
    const { nextItems } = await setup(aCollection({ visibility: 'unlisted' }));
    (await nextItems()).flush({ items: [], nextCursor: null });
    expect(await screen.findByText('Con enlace')).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Ver la página pública' });
    expect(link.getAttribute('href')).toBe(`/c/${COLLECTION_ID}`);
  });

  it('sin ítems, invita a añadir el primero', async () => {
    const { nextItems } = await setup();
    (await nextItems()).flush({ items: [], nextCursor: null });

    const add = await screen.findByRole('link', { name: 'Añadir el primer ítem' });
    expect(add.getAttribute('href')).toBe(`/collections/${COLLECTION_ID}/items/new`);
  });

  it('busca por título tras una pausa al escribir', async () => {
    const user = userEvent.setup();
    const { nextItems } = await setup();
    (await nextItems()).flush({ items: [anItem()], nextCursor: null });

    await user.type(await screen.findByRole('searchbox', { name: 'Buscar por título' }), 'ico');
    await new Promise((resolve) => setTimeout(resolve, SEARCH_DEBOUNCE_MS + 50));

    const search = await nextItems();
    expect(search.request.params.get('q')).toBe('ico');
    search.flush({ items: [], nextCursor: null });

    expect(await screen.findByText('Ningún ítem coincide con los filtros.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Quitar filtros' }));
    const cleared = await nextItems();
    expect(cleared.request.params.has('q')).toBe(false);
    cleared.flush({ items: [anItem()], nextCursor: null });
  });

  it('filtra por clase y por un campo específico de esa clase', async () => {
    const user = userEvent.setup();
    const { nextItems } = await setup();
    (await nextItems()).flush({ items: [anItem()], nextCursor: null });

    await user.click(await screen.findByRole('combobox', { name: 'Clase' }));
    await user.click(await screen.findByRole('option', { name: 'Juego' }));
    const byKind = await nextItems();
    expect(byKind.request.params.get('kind')).toBe('game');
    byKind.flush({ items: [anItem()], nextCursor: null });

    await user.click(await screen.findByRole('combobox', { name: 'Región' }));
    await user.click(await screen.findByRole('option', { name: 'PAL' }));
    const byRegion = await nextItems();
    expect(byRegion.request.params.get('kind')).toBe('game');
    expect(byRegion.request.params.get('attr.region')).toBe('pal');
    byRegion.flush({ items: [anItem()], nextCursor: null });
  });

  it('filtra por los campos propios de la colección con el prefijo cf.', async () => {
    const user = userEvent.setup();
    const { nextItems } = await setup(aCollection({ customFields: CUSTOM_FIELDS }));
    (await nextItems()).flush({ items: [anItem()], nextCursor: null });

    await user.click(await screen.findByRole('combobox', { name: 'Balda' }));
    await user.click(await screen.findByRole('option', { name: 'Abajo' }));
    const byShelf = await nextItems();
    expect(byShelf.request.params.get('cf.cf_shelf001')).toBe('o_down0001');
    byShelf.flush({ items: [anItem()], nextCursor: null });

    await user.type(screen.getByRole('spinbutton', { name: 'Horas' }), '40');
    await user.tab();
    const byHours = await nextItems();
    expect(byHours.request.params.get('cf.cf_shelf001')).toBe('o_down0001');
    expect(byHours.request.params.get('cf.cf_hours001')).toBe('40');
    byHours.flush({ items: [], nextCursor: null });
  });

  it('carga la página siguiente con el cursor', async () => {
    const user = userEvent.setup();
    const { nextItems } = await setup();
    (await nextItems()).flush({ items: [anItem()], nextCursor: 'c-1' });

    await user.click(await screen.findByRole('button', { name: 'Cargar más' }));
    const more = await nextItems();
    expect(more.request.params.get('cursor')).toBe('c-1');
    more.flush({
      items: [anItem({ id: '0194a000-0000-7000-8000-000000000102', title: 'Ico' })],
      nextCursor: null,
    });

    expect(await screen.findByRole('link', { name: 'Ico' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Shadow of the Colossus' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cargar más' })).toBeNull();
  });

  it('descarga el informe en PDF en el idioma de la interfaz', async () => {
    const user = userEvent.setup();
    const created = vi.fn(() => 'blob:report');
    const revoked = vi.fn();
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL: created, revokeObjectURL: revoked }),
    );
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    const { http, nextItems } = await setup();
    (await nextItems()).flush({ items: [anItem()], nextCursor: null });

    await user.click(await screen.findByRole('button', { name: 'Informe PDF' }));
    const req = await vi.waitFor(() =>
      http.expectOne((r) => r.url === `${API}/collections/${COLLECTION_ID}/appraisal`),
    );
    expect(req.request.params.get('lang')).toBe('es');
    req.flush(new Blob(['%PDF-'], { type: 'application/pdf' }));
    await vi.waitFor(() => {
      expect(click).toHaveBeenCalledOnce();
    });
    expect(created).toHaveBeenCalledOnce();
    expect(revoked).toHaveBeenCalledWith('blob:report');
    click.mockRestore();
    vi.unstubAllGlobals();
  });

  it('avisa si no se puede generar el informe', async () => {
    const user = userEvent.setup();
    const { http, nextItems } = await setup();
    (await nextItems()).flush({ items: [anItem()], nextCursor: null });

    await user.click(await screen.findByRole('button', { name: 'Informe PDF' }));
    (
      await vi.waitFor(() =>
        http.expectOne((r) => r.url === `${API}/collections/${COLLECTION_ID}/appraisal`),
      )
    ).flush(null, { status: 500, statusText: 'Server Error' });
    expect(await screen.findByText(/No se ha podido generar el informe/)).toBeTruthy();
  });
});
