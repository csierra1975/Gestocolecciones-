import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { render, screen, within } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { provideTestingI18n } from '../../shared/testing/i18n.testing';
import {
  anItem,
  API,
  backend,
  COLLECTION_ID,
  collectionsTestingProviders,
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
});
