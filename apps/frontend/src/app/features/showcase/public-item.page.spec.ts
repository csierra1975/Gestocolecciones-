import { render, screen } from '@testing-library/angular';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import { PublicItemPage } from './public-item.page';
import {
  API,
  aPublicCollection,
  aPublicItem,
  COLLECTION_ID,
  httpTestingProviders,
  ITEM_ID,
  PLATFORMS,
  problem,
  testBackend,
  VIDEOGAMES,
} from './showcase.testing';

async function setup() {
  await render(PublicItemPage, {
    imports: [provideTestingI18n()],
    providers: httpTestingProviders(),
    inputs: { collectionId: COLLECTION_ID, itemId: ITEM_ID },
  });
  return testBackend();
}

describe('PublicItemPage', () => {
  it('enseña los campos del ítem, sus campos propios públicos y sus notas, sin compra', async () => {
    const http = await setup();
    http.expectOne(`${API}/public/collections/${COLLECTION_ID}`).flush(aPublicCollection());
    http
      .expectOne(`${API}/public/collections/${COLLECTION_ID}/items/${ITEM_ID}`)
      .flush(aPublicItem({ description: 'Edición platinum' }));
    http.expectOne(`${API}/platforms`).flush(PLATFORMS);
    (await vi.waitFor(() => http.expectOne(`${API}/collection-types/videogames`))).flush(
      VIDEOGAMES,
    );

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Shadow of the Colossus' }),
    ).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Volver a Retro PAL' }).getAttribute('href')).toBe(
      `/c/${COLLECTION_ID}`,
    );
    expect(screen.getByText('PlayStation 2')).toBeTruthy();
    expect(screen.getByText('Horas')).toBeTruthy();
    expect(screen.getByText('40')).toBeTruthy();
    expect(screen.getByText('Edición platinum')).toBeTruthy();
    expect(screen.getByText('joya')).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Compra' })).toBeNull();
  });

  it('un ítem oculto o que no existe da el mismo aviso, sin reintentar', async () => {
    const http = await setup();
    http.expectOne(`${API}/public/collections/${COLLECTION_ID}`).flush(aPublicCollection());
    http
      .expectOne(`${API}/public/collections/${COLLECTION_ID}/items/${ITEM_ID}`)
      .flush(problem(404, 'item_not_found'), { status: 404, statusText: 'Not Found' });
    http.expectOne(`${API}/platforms`).flush(PLATFORMS);
    expect(await screen.findByText('Este ítem no existe o no está a la vista.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /Reintentar/ })).toBeNull();
  });
});
