import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { render, screen } from '@testing-library/angular';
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
  PS2,
} from './collections.testing';
import { ItemFormPage } from './item-form.page';

const ITEM_URL = `${API}/collections/${COLLECTION_ID}/items/${ITEM_ID}`;

async function setup(itemId?: string) {
  await render(ItemFormPage, {
    imports: [provideTestingI18n()],
    providers: collectionsTestingProviders(),
    inputs: { collectionId: COLLECTION_ID, ...(itemId ? { itemId } : {}) },
  });
  const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
  const http = backend();
  if (itemId) http.expectOne(ITEM_URL).flush(anItem({ version: 4, tags: ['favorito'] }));
  await flushCollectionContext(http);
  return { http, navigate };
}

async function choose(label: RegExp | string, option: string): Promise<void> {
  await userEvent.click(await screen.findByRole('combobox', { name: label }));
  await userEvent.click(await screen.findByRole('option', { name: option }));
}

describe('ItemFormPage', () => {
  it('alta manual: elegir la clase muestra sus campos y se envía el ítem completo', async () => {
    const user = userEvent.setup();
    const { http, navigate } = await setup();

    expect(screen.queryByRole('combobox', { name: /Formato/ })).toBeNull();
    await choose(/Clase/, 'Juego');
    await user.type(await screen.findByRole('textbox', { name: /Título/ }), 'Ico');
    await choose(/Plataforma/, 'PlayStation 2');
    await choose(/Formato/, 'Físico');
    await choose(/Estado general/, 'Muy bueno');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    const request = http.expectOne(`${API}/collections/${COLLECTION_ID}/items`);
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toMatchObject({
      kind: 'game',
      title: 'Ico',
      status: 'owned',
      quantity: 1,
      attributes: { platform: PS2, format: 'physical' },
      condition: { grade: 'very_good' },
    });
    request.flush(anItem({ title: 'Ico' }));

    await vi.waitFor(() => {
      expect(navigate).toHaveBeenCalledWith(['/collections', COLLECTION_ID, 'items', ITEM_ID]);
    });
  });

  it('no envía el alta si faltan campos obligatorios de la clase', async () => {
    const user = userEvent.setup();
    const { http } = await setup();
    await choose(/Clase/, 'Juego');
    await user.type(await screen.findByRole('textbox', { name: /Título/ }), 'Ico');
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    expect((await screen.findAllByText('Este campo es obligatorio.')).length).toBe(2);
    http.expectNone(`${API}/collections/${COLLECTION_ID}/items`);
  });

  it('edición: parte de los valores guardados y envía un parche con la versión', async () => {
    const user = userEvent.setup();
    const { http } = await setup(ITEM_ID);

    const title = await screen.findByRole('textbox', { name: /Título/ });
    expect((title as HTMLInputElement).value).toBe('Shadow of the Colossus');
    expect(screen.queryByRole('combobox', { name: /Clase/ })).toBeNull();
    await user.clear(screen.getByRole('textbox', { name: /Etiquetas/ }));
    await user.click(screen.getByRole('button', { name: 'Guardar' }));

    const request = http.expectOne(ITEM_URL);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.headers.get('If-Match')).toBe('W/"4"');
    expect(request.request.body).toMatchObject({
      title: 'Shadow of the Colossus',
      tags: [],
      purchasePrice: null,
      condition: null,
      attributes: { platform: PS2, format: 'physical', region: 'pal', edition: null },
    });
    request.flush(problem(409, 'item_version_conflict'), { status: 409, statusText: 'Conflict' });

    expect(
      await screen.findByText(
        'El ítem ha cambiado desde que lo abriste. Recarga e inténtalo de nuevo.',
      ),
    ).toBeTruthy();
  });

  it('muestra bajo el campo el error que el servidor da para un atributo', async () => {
    const user = userEvent.setup();
    const { http } = await setup(ITEM_ID);
    await user.click(await screen.findByRole('button', { name: 'Guardar' }));
    http
      .expectOne(ITEM_URL)
      .flush(
        problem(422, 'validation_failed', [
          { path: 'attributes.platform', code: 'unknown_platform' },
        ]),
        { status: 422, statusText: 'Unprocessable' },
      );

    expect(await screen.findByText('Esa plataforma no está en el catálogo.')).toBeTruthy();
  });
});
