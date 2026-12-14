import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import {
  aCollection,
  API,
  backend,
  COLLECTION_ID,
  collectionsTestingProviders,
  problem,
} from './collections.testing';
import { CollectionsListPage } from './collections-list.page';

async function setup() {
  await render(CollectionsListPage, {
    imports: [provideTestingI18n()],
    providers: collectionsTestingProviders(),
  });
  return backend();
}

describe('CollectionsListPage', () => {
  it('muestra un esqueleto mientras carga y después las colecciones con su tipo', async () => {
    const http = await setup();
    expect(screen.getByRole('status', { name: 'Cargando tus colecciones' })).toBeTruthy();

    http
      .expectOne(`${API}/collections`)
      .flush({ items: [aCollection({ description: 'Solo PAL' })] });

    const link = await screen.findByRole('link', { name: 'Mis juegos' });
    expect(link.getAttribute('href')).toBe(`/collections/${COLLECTION_ID}`);
    expect(screen.getByText('Videojuegos')).toBeTruthy();
    expect(screen.getByText('Solo PAL')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Nueva colección' })).toBeTruthy();
  });

  it('sin colecciones, invita a crear la primera', async () => {
    const http = await setup();
    http.expectOne(`${API}/collections`).flush({ items: [] });

    const create = await screen.findByRole('link', { name: 'Crear mi primera colección' });
    expect(create.getAttribute('href')).toBe('/collections/new');
    expect(screen.getByText('Aún no tienes colecciones.')).toBeTruthy();
  });

  it('si falla la carga, permite reintentar', async () => {
    const user = userEvent.setup();
    const http = await setup();
    http
      .expectOne(`${API}/collections`)
      .flush(problem(500, 'internal_error'), { status: 500, statusText: 'Error' });

    await user.click(await screen.findByRole('button', { name: 'Reintentar' }));
    http.expectOne(`${API}/collections`).flush({ items: [aCollection()] });

    expect(await screen.findByRole('link', { name: 'Mis juegos' })).toBeTruthy();
  });

  it('borra una colección tras confirmarlo', async () => {
    const user = userEvent.setup();
    const http = await setup();
    http.expectOne(`${API}/collections`).flush({ items: [aCollection()] });

    await user.click(await screen.findByRole('button', { name: 'Borrar Mis juegos' }));
    const dialog = (await screen.findAllByRole('alertdialog', { hidden: true })).at(-1);
    if (!dialog) throw new Error('Falta el diálogo de confirmación');
    expect(within(dialog).getByText(/Se borrará «Mis juegos»/)).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Borrar', hidden: true }));

    const request = http.expectOne(`${API}/collections/${COLLECTION_ID}`);
    expect(request.request.method).toBe('DELETE');
    request.flush(null, { status: 204, statusText: 'No Content' });

    expect(await screen.findByText('Aún no tienes colecciones.')).toBeTruthy();
  });
});
