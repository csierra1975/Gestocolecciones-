import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { PublicCollectionPage } from './public-collection.page';
import {
  API,
  aPublicCollection,
  aPublicItem,
  COLLECTION_ID,
  httpTestingProviders,
  PLATFORMS,
  problem,
  testBackend,
  VIDEOGAMES,
} from './showcase.testing';

const ITEMS_URL = `${API}/public/collections/${COLLECTION_ID}/items`;

async function setup() {
  await render(PublicCollectionPage, {
    imports: [provideTestingI18n()],
    providers: httpTestingProviders(),
    inputs: { collectionId: COLLECTION_ID },
  });
  return testBackend();
}

describe('PublicCollectionPage', () => {
  it('enseña la colección, quién la comparte y sus ítems con enlace a la ficha pública', async () => {
    const http = await setup();
    http.expectOne(`${API}/public/collections/${COLLECTION_ID}`).flush(aPublicCollection());
    http
      .expectOne((r) => r.url === ITEMS_URL)
      .flush({ items: [aPublicItem()], nextCursor: 'next' });
    http.expectOne(`${API}/platforms`).flush(PLATFORMS);
    (await vi.waitFor(() => http.expectOne(`${API}/collection-types/videogames`))).flush(
      VIDEOGAMES,
    );

    expect(await screen.findByRole('heading', { level: 1, name: 'Retro PAL' })).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Colección de Ada' }).getAttribute('href')).toBe(
      '/u/ada_retro',
    );
    expect(screen.getByText('1 ítems')).toBeTruthy();
    const item = screen.getByRole('link', { name: 'Shadow of the Colossus' });
    expect(item.getAttribute('href')).toBe(
      `/c/${COLLECTION_ID}/items/01940000-0000-7000-8000-0000000a0001`,
    );
    expect(screen.getByText('PlayStation 2')).toBeTruthy();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Cargar más' }));
    const more = http.expectOne((r) => r.url === ITEMS_URL && r.params.get('cursor') === 'next');
    more.flush({
      items: [aPublicItem({ id: '01940000-0000-7000-8000-0000000a0002', title: 'Ico' })],
      nextCursor: null,
    });
    expect(await screen.findByRole('link', { name: 'Ico' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Cargar más' })).toBeNull();
  });

  it('sin perfil público ni ítems a la vista, lo dice', async () => {
    const http = await setup();
    http
      .expectOne(`${API}/public/collections/${COLLECTION_ID}`)
      .flush(aPublicCollection({ owner: null, itemCount: 0 }));
    http.expectOne((r) => r.url === ITEMS_URL).flush({ items: [], nextCursor: null });
    http.expectOne(`${API}/platforms`).flush(PLATFORMS);
    (await vi.waitFor(() => http.expectOne(`${API}/collection-types/videogames`))).flush(
      VIDEOGAMES,
    );
    expect(await screen.findByText('Colección compartida')).toBeTruthy();
    expect(screen.getByText('Esta colección no tiene ítems a la vista.')).toBeTruthy();
  });

  it('una colección privada o inexistente da el mismo aviso, sin reintentar', async () => {
    const http = await setup();
    http
      .expectOne(`${API}/public/collections/${COLLECTION_ID}`)
      .flush(problem(404, 'collection_not_found'), { status: 404, statusText: 'Not Found' });
    http
      .expectOne((r) => r.url === ITEMS_URL)
      .flush(problem(404, 'collection_not_found'), {
        status: 404,
        statusText: 'Not Found',
      });
    http.expectOne(`${API}/platforms`).flush(PLATFORMS);
    expect(await screen.findByText('Esta colección no existe o no está compartida.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Reintentar/ })).toBeNull();
  });

  it('si falla cargar más, avisa y deja la lista como estaba', async () => {
    const http = await setup();
    http.expectOne(`${API}/public/collections/${COLLECTION_ID}`).flush(aPublicCollection());
    http
      .expectOne((r) => r.url === ITEMS_URL)
      .flush({ items: [aPublicItem()], nextCursor: 'next' });
    http.expectOne(`${API}/platforms`).flush(PLATFORMS);
    (await vi.waitFor(() => http.expectOne(`${API}/collection-types/videogames`))).flush(
      VIDEOGAMES,
    );
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Cargar más' }));
    http
      .expectOne((r) => r.url === ITEMS_URL && r.params.get('cursor') === 'next')
      .flush(problem(500, 'internal_error'), { status: 500, statusText: 'Error' });
    expect(
      await screen.findByText(
        'No podemos continuar ahora mismo. Revisa tu conexión e inténtalo de nuevo.',
      ),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Shadow of the Colossus' })).toBeTruthy();
  });
});
