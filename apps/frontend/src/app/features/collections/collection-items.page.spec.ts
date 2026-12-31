import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import type { TestRequest } from '@angular/common/http/testing';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { CollectionItemsPage } from './collection-items.page';
import {
  aCollection,
  aListedItem,
  API,
  backend,
  COLLECTION_ID,
  collectionsTestingProviders,
  CUSTOM_FIELDS,
  flushCollectionContext,
  ITEM_ID,
  PS2,
} from './collections.testing';
import type { ItemGroup, ListedItem } from './collection-view-model';
import { VIEW_PREFERENCES_KEY } from './collection-view.preferences';
import { SEARCH_DEBOUNCE_MS } from './ui/item-filters.component';

const OTHER_ID = '0194a000-0000-7000-8000-000000000102';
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

const page = (items: ListedItem[], groups: ItemGroup[] = [], nextCursor: string | null = null) => ({
  items,
  groups,
  nextCursor,
});

const compactScreen = (matches: boolean) => {
  vi.stubGlobal('matchMedia', (query: string) => ({
    matches: matches && query.includes('max-width: 599px'),
    media: query,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
  }));
};

describe('CollectionItemsPage', () => {
  beforeEach(() => {
    localStorage.clear();
    compactScreen(false);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('guarda las acciones menos usadas detrás de «Más» y siempre deja volver', async () => {
    const { nextItems } = await setup();
    (await nextItems()).flush(page([]));
    // «Más» solo se ve en pantallas estrechas; aquí se prueba que despliega, no el tamaño.
    const more = (await screen.findByText('Más')).closest('button')!;
    expect(more.getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(more);
    expect(more.getAttribute('aria-expanded')).toBe('true');
    expect(
      screen.getByRole('link', { name: 'Volver a mis colecciones' }).getAttribute('href'),
    ).toBe('/collections');
  });

  it('muestra la colección y sus ítems con plataforma, estado y conservación', async () => {
    const { nextItems } = await setup();
    const request = await nextItems();
    expect(request.request.params.get('limit')).toBe('24');
    request.flush({
      items: [aListedItem({ condition: { grade: 'very_good' }, quantity: 2 })],
      groups: [],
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
    (await nextItems()).flush({ items: [], groups: [], nextCursor: null });
    expect(await screen.findByText('Con enlace')).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Ver la página pública' });
    expect(link.getAttribute('href')).toBe(`/c/${COLLECTION_ID}`);
  });

  it('cambia el enlace secreto tras confirmarlo y enlaza el nuevo', async () => {
    const user = userEvent.setup();
    const { http, nextItems } = await setup(aCollection({ visibility: 'unlisted' }));
    (await nextItems()).flush({ items: [], groups: [], nextCursor: null });

    await user.click(await screen.findByRole('button', { name: 'Cambiar enlace' }));
    const dialog = (await screen.findAllByRole('alertdialog', { hidden: true })).at(-1);
    if (!dialog) throw new Error('Falta el diálogo de confirmación');
    expect(within(dialog).getByText(/dejará de funcionar/)).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Cambiar enlace', hidden: true }));

    const request = http.expectOne(`${API}/collections/${COLLECTION_ID}/share-link`);
    expect(request.request.method).toBe('POST');
    expect(request.request.headers.get('If-Match')).toBe('W/"1"');
    request.flush(aCollection({ visibility: 'unlisted', shareId: OTHER_ID, version: 2 }));

    expect(await screen.findByText('Enlace cambiado. El anterior ya no funciona.')).toBeTruthy();
    const link = screen.getByRole('link', { name: 'Ver la página pública' });
    expect(link.getAttribute('href')).toBe(`/c/${OTHER_ID}`);
  });

  it('una colección pública no ofrece cambiar el enlace', async () => {
    const { nextItems } = await setup(aCollection({ visibility: 'public' }));
    (await nextItems()).flush({ items: [], groups: [], nextCursor: null });
    expect(await screen.findByText('Pública')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cambiar enlace' })).toBeNull();
  });

  it('sin ítems, invita a añadir el primero', async () => {
    const { nextItems } = await setup();
    (await nextItems()).flush({ items: [], groups: [], nextCursor: null });

    const add = await screen.findByRole('link', { name: 'Añadir el primer ítem' });
    expect(add.getAttribute('href')).toBe(`/collections/${COLLECTION_ID}/items/new`);
  });

  it('busca por título tras una pausa al escribir', async () => {
    const user = userEvent.setup();
    const { nextItems } = await setup();
    (await nextItems()).flush({ items: [aListedItem()], groups: [], nextCursor: null });

    await user.type(await screen.findByRole('searchbox', { name: 'Buscar por título' }), 'ico');
    await new Promise((resolve) => setTimeout(resolve, SEARCH_DEBOUNCE_MS + 50));

    const search = await nextItems();
    expect(search.request.params.get('q')).toBe('ico');
    search.flush({ items: [], groups: [], nextCursor: null });

    expect(await screen.findByText('Ningún ítem coincide con los filtros.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Quitar filtros' }));
    const cleared = await nextItems();
    expect(cleared.request.params.has('q')).toBe(false);
    cleared.flush({ items: [aListedItem()], groups: [], nextCursor: null });
  });

  it('filtra por clase y por un campo específico de esa clase', async () => {
    const user = userEvent.setup();
    const { nextItems } = await setup();
    (await nextItems()).flush({ items: [aListedItem()], groups: [], nextCursor: null });

    await user.click(await screen.findByRole('combobox', { name: 'Clase' }));
    await user.click(await screen.findByRole('option', { name: 'Juego' }));
    const byKind = await nextItems();
    expect(byKind.request.params.get('kind')).toBe('game');
    byKind.flush({ items: [aListedItem()], groups: [], nextCursor: null });

    await user.click(await screen.findByRole('combobox', { name: 'Región' }));
    await user.click(await screen.findByRole('option', { name: 'PAL' }));
    const byRegion = await nextItems();
    expect(byRegion.request.params.get('kind')).toBe('game');
    expect(byRegion.request.params.get('attr.region')).toBe('pal');
    byRegion.flush({ items: [aListedItem()], groups: [], nextCursor: null });
  });

  it('filtra por los campos propios de la colección con el prefijo cf.', async () => {
    const user = userEvent.setup();
    const { nextItems } = await setup(aCollection({ customFields: CUSTOM_FIELDS }));
    (await nextItems()).flush({ items: [aListedItem()], groups: [], nextCursor: null });

    await user.click(await screen.findByRole('combobox', { name: 'Balda' }));
    await user.click(await screen.findByRole('option', { name: 'Abajo' }));
    const byShelf = await nextItems();
    expect(byShelf.request.params.get('cf.cf_shelf001')).toBe('o_down0001');
    byShelf.flush({ items: [aListedItem()], groups: [], nextCursor: null });

    await user.type(screen.getByRole('spinbutton', { name: 'Horas' }), '40');
    await user.tab();
    const byHours = await nextItems();
    expect(byHours.request.params.get('cf.cf_shelf001')).toBe('o_down0001');
    expect(byHours.request.params.get('cf.cf_hours001')).toBe('40');
    byHours.flush({ items: [], groups: [], nextCursor: null });
  });

  it('carga la página siguiente con el cursor', async () => {
    const user = userEvent.setup();
    const { nextItems } = await setup();
    (await nextItems()).flush({ items: [aListedItem()], groups: [], nextCursor: 'c-1' });

    await user.click(await screen.findByRole('button', { name: 'Cargar más' }));
    const more = await nextItems();
    expect(more.request.params.get('cursor')).toBe('c-1');
    more.flush({
      items: [aListedItem({ id: '0194a000-0000-7000-8000-000000000102', title: 'Ico' })],
      groups: [],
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
    (await nextItems()).flush({ items: [aListedItem()], groups: [], nextCursor: null });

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
    (await nextItems()).flush({ items: [aListedItem()], groups: [], nextCursor: null });

    await user.click(await screen.findByRole('button', { name: 'Informe PDF' }));
    (
      await vi.waitFor(() =>
        http.expectOne((r) => r.url === `${API}/collections/${COLLECTION_ID}/appraisal`),
      )
    ).flush(null, { status: 500, statusText: 'Server Error' });
    expect(await screen.findByText(/No se ha podido generar el informe/)).toBeTruthy();
  });

  describe('vistas', () => {
    const covered = aListedItem({
      attributes: { platform: PS2, edition: 'Platinum' },
      purchasePrice: { amountMinor: 2550, currency: 'EUR' },
      work: {
        coverUrl: 'https://images.igdb.com/co1.jpg',
        releaseYear: 2005,
        provider: 'igdb',
        subtitle: null,
      },
    });

    it('en tarjetas enseña la portada, los datos elegidos y el proveedor, y lo recuerda', async () => {
      const user = userEvent.setup();
      const { nextItems } = await setup();
      (await nextItems()).flush(page([covered]));
      expect(await screen.findByRole('button', { name: 'Lista', pressed: true })).toBeTruthy();
      expect(document.querySelector('img')).toBeNull();
      expect(screen.queryByRole('combobox', { name: 'Datos de cada ítem' })).toBeNull();

      await user.click(screen.getByRole('button', { name: 'Tarjetas' }));

      await vi.waitFor(() => {
        expect(document.querySelector('img')?.src).toBe('https://images.igdb.com/co1.jpg');
      });
      const link = screen.getByRole('link', { name: 'Shadow of the Colossus' });
      expect(link.getAttribute('href')).toBe(`/collections/${COLLECTION_ID}/items/${ITEM_ID}`);
      expect(screen.getByText('Platinum')).toBeTruthy();
      expect(screen.getByText(/25,50\s€/)).toBeTruthy();
      expect(screen.queryByText('2005')).toBeNull();
      expect(screen.getByRole('link', { name: 'Datos de IGDB' }).getAttribute('href')).toBe(
        'https://www.igdb.com',
      );

      screen.getByRole('combobox', { name: 'Datos de cada ítem' }).focus();
      await user.keyboard('{ArrowDown}');
      await user.click(await screen.findByRole('option', { name: 'Año' }));
      expect(await screen.findByText('2005')).toBeTruthy();
      expect(JSON.parse(localStorage.getItem(VIEW_PREFERENCES_KEY) ?? '{}')).toEqual({
        view: 'cards',
        fields: ['setName', 'authors', 'platform', 'releaseYear', 'edition', 'status', 'value'],
      });
    });

    it('las cartas dicen su expansión en la lista y se agrupan por ella', async () => {
      const user = userEvent.setup();
      const card = aListedItem({
        kind: 'card',
        title: 'Relámpago',
        platformId: null,
        attributes: {},
        condition: { grade: 'near_mint' },
        work: {
          coverUrl: 'https://cards.scryfall.io/normal/front/a.jpg',
          releaseYear: 2009,
          provider: 'scryfall',
          subtitle: 'Magic 2010 · 146',
        },
      });
      const { nextItems } = await setup(aCollection({ typeId: 'magic_cards' }));
      (await nextItems()).flush(page([card]));
      expect(await screen.findByText('Magic 2010 · 146')).toBeTruthy();
      expect(screen.getByText('Casi perfecta (Near Mint)')).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Datos de Scryfall' })).toBeTruthy();

      screen.getByRole('combobox', { name: 'Agrupar por' }).focus();
      await user.keyboard('{ArrowDown}');
      expect(screen.queryByRole('option', { name: 'Plataforma' })).toBeNull();
      expect(screen.queryByRole('combobox', { name: 'Plataforma' })).toBeNull();
      await user.click(await screen.findByRole('option', { name: 'Expansión' }));
      const grouped = await nextItems();
      expect(grouped.request.params.get('group')).toBe('setName');
      grouped.flush(page([{ ...card, group: 'Magic 2010' }], [{ key: 'Magic 2010', count: 1 }]));
      expect(await screen.findByRole('region', { name: /Magic 2010/ })).toBeTruthy();

      await user.click(screen.getByRole('button', { name: 'Tarjetas' }));
      await vi.waitFor(() => {
        expect(document.querySelector('img')?.style.objectFit).toBe('contain');
      });
    });

    it('los libros dicen autor y editorial una sola vez y se agrupan por autor', async () => {
      const user = userEvent.setup();
      const book = aListedItem({
        kind: 'book',
        title: 'La sombra del viento',
        platformId: null,
        attributes: {},
        work: {
          coverUrl: null,
          releaseYear: 2016,
          provider: 'openlibrary',
          subtitle: 'Carlos Ruiz Zafón · Booket',
        },
      });
      const { nextItems } = await setup(aCollection({ typeId: 'books' }));
      (await nextItems()).flush(page([book]));
      expect(await screen.findByText('Carlos Ruiz Zafón · Booket')).toBeTruthy();
      expect(screen.getByRole('link', { name: 'Datos de Open Library' })).toBeTruthy();

      await user.click(screen.getByRole('button', { name: 'Tarjetas' }));
      expect(await screen.findAllByText('Carlos Ruiz Zafón · Booket')).toHaveLength(1);

      screen.getByRole('combobox', { name: 'Agrupar por' }).focus();
      await user.keyboard('{ArrowDown}');
      expect(screen.queryByRole('option', { name: 'Expansión' })).toBeNull();
      await user.click(await screen.findByRole('option', { name: 'Autor' }));
      expect((await nextItems()).request.params.get('group')).toBe('authors');
    });

    it('si la portada no carga, deja una cubierta con el título', async () => {
      localStorage.setItem(VIEW_PREFERENCES_KEY, JSON.stringify({ view: 'cards' }));
      const { nextItems } = await setup();
      (await nextItems()).flush(page([covered]));
      const image = await vi.waitFor(() => {
        const found = document.querySelector('img');
        if (!found) throw new Error('sin portada');
        return found;
      });
      image.dispatchEvent(new Event('error'));
      await vi.waitFor(() => {
        expect(document.querySelector('img')).toBeNull();
      });
      expect(screen.getAllByText('Shadow of the Colossus')).toHaveLength(2);
    });

    it('en portadas, tocar una enseña sus datos y otro toque la cierra', async () => {
      const user = userEvent.setup();
      localStorage.setItem(VIEW_PREFERENCES_KEY, JSON.stringify({ view: 'covers' }));
      const { nextItems } = await setup();
      (await nextItems()).flush(page([covered]));

      const cover = await screen.findByRole('button', { name: 'Shadow of the Colossus' });
      expect(cover.ariaExpanded).toBe('false');
      await user.click(cover);
      expect(cover.ariaExpanded).toBe('true');
      expect(screen.getByRole('link', { name: 'Shadow of the Colossus' })).toBeTruthy();
      await user.keyboard('{Escape}');
      expect(cover.ariaExpanded).toBe('false');
    });

    it('en el móvil empieza en tarjetas, salvo que se haya elegido otra vista', async () => {
      compactScreen(true);
      const { nextItems } = await setup();
      (await nextItems()).flush(page([covered]));
      expect(await screen.findByRole('button', { name: 'Tarjetas', pressed: true })).toBeTruthy();
    });

    it('agrupa con los totales de la API, conserva el grupo al quitar filtros y lo recuerda', async () => {
      const user = userEvent.setup();
      const { nextItems } = await setup();
      (await nextItems()).flush(page([covered]));

      await user.click(await screen.findByRole('combobox', { name: 'Agrupar por' }));
      await user.click(await screen.findByRole('option', { name: 'Plataforma' }));
      const grouped = await nextItems();
      expect(grouped.request.params.get('group')).toBe('platform');
      grouped.flush(
        page(
          [
            aListedItem({ group: PS2 }),
            aListedItem({ id: OTHER_ID, title: 'Cable', platformId: null, group: 'none' }),
          ],
          [
            { key: PS2, count: 31 },
            { key: 'none', count: 1 },
          ],
          'c-1',
        ),
      );
      expect(
        await screen.findByRole('heading', { name: 'PlayStation 2 31 en total' }),
      ).toBeTruthy();
      expect(screen.getByRole('heading', { name: 'Sin plataforma 1 en total' })).toBeTruthy();

      await user.click(screen.getByRole('combobox', { name: 'Ordenar por' }));
      await user.click(await screen.findByRole('option', { name: 'Precio más alto' }));
      const sorted = await nextItems();
      expect(sorted.request.params.get('sort')).toBe('value');
      expect(sorted.request.params.get('order')).toBe('desc');
      expect(sorted.request.params.get('group')).toBe('platform');
      sorted.flush(page([]));

      await user.click(await screen.findByRole('combobox', { name: 'Estado' }));
      await user.click(await screen.findByRole('option', { name: 'Vendido' }));
      (await nextItems()).flush(page([]));
      await user.click(await screen.findByRole('button', { name: 'Quitar filtros' }));
      const cleared = await nextItems();
      expect(cleared.request.params.has('status')).toBe(false);
      expect(cleared.request.params.get('group')).toBe('platform');
      cleared.flush(page([]));
      expect(JSON.parse(localStorage.getItem(VIEW_PREFERENCES_KEY) ?? '{}')).toEqual({
        sort: 'value',
        order: 'desc',
        group: 'platform',
      });
    });

    it('al volver pide el listado con el orden y el grupo recordados', async () => {
      localStorage.setItem(
        VIEW_PREFERENCES_KEY,
        JSON.stringify({ sort: 'releaseYear', order: 'asc', group: 'status' }),
      );
      const { nextItems } = await setup();
      const request = await nextItems();
      expect(request.request.params.get('sort')).toBe('releaseYear');
      expect(request.request.params.get('order')).toBe('asc');
      expect(request.request.params.get('group')).toBe('status');
      request.flush(page([]));
    });
  });
});
