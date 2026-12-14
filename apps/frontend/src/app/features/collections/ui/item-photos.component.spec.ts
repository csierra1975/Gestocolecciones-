import { render, screen } from '@testing-library/angular';
import userEvent from '@testing-library/user-event';
import { ConfirmationService } from 'primeng/api';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { Component } from '@angular/core';
import { provideTestingI18n } from '../../../shared/testing/i18n.testing';
import {
  API,
  backend,
  COLLECTION_ID,
  collectionsTestingProviders,
  ITEM_ID,
  problem,
} from '../collections.testing';
import { ItemPhotosComponent } from './item-photos.component';

const PHOTOS_URL = `${API}/collections/${COLLECTION_ID}/items/${ITEM_ID}/photos`;

const aPhoto = (n: number) => ({
  id: `0194a000-0000-7000-8000-00000000f00${String(n)}`,
  itemId: ITEM_ID,
  url: `https://storage.test/${String(n).padStart(32, '0')}.webp?sig=x`,
  urlExpiresAt: '2026-12-01T10:05:00.000Z',
  contentType: 'image/webp',
  width: 640,
  height: 480,
  sizeBytes: 1000,
  createdAt: '2026-12-01T10:00:00.000Z',
});

/** La galería dentro de una página con su diálogo de confirmación, como en la ficha. */
@Component({
  imports: [ItemPhotosComponent, ConfirmDialogModule],
  providers: [ConfirmationService],
  template: `<app-item-photos
      collectionId="${COLLECTION_ID}"
      itemId="${ITEM_ID}"
      itemTitle="Ico"
    /><p-confirmdialog />`,
})
class HostComponent {}

async function setup(photos = [aPhoto(1)]) {
  await render(HostComponent, {
    imports: [provideTestingI18n()],
    providers: collectionsTestingProviders(),
  });
  const http = backend();
  (await vi.waitFor(() => http.expectOne(PHOTOS_URL))).flush({ items: photos });
  return http;
}

const file = (name: string, type: string, size = 10) =>
  new File([new Uint8Array(size)], name, { type });

describe('ItemPhotosComponent', () => {
  it('muestra las fotos con texto alternativo y el contador', async () => {
    await setup([aPhoto(1), aPhoto(2)]);
    expect(await screen.findByRole('img', { name: 'Foto 2 de Ico' })).toBeTruthy();
    expect(screen.getByText('2 / 12')).toBeTruthy();
  });

  it('sube los ficheros elegidos tal cual y los añade a la galería', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const http = await setup([]);
    expect(await screen.findByText('Aún no hay fotos de este ítem.')).toBeTruthy();

    const input = document.querySelector<HTMLInputElement>('input[type=file]');
    const jpeg = file('ico.jpg', 'image/jpeg');
    await user.upload(input as HTMLInputElement, jpeg);

    const request = await vi.waitFor(() =>
      http.expectOne((req) => req.method === 'POST' && req.url === PHOTOS_URL),
    );
    expect(request.request.body).toBe(jpeg);
    request.flush(aPhoto(3));
    expect(await screen.findByRole('img', { name: 'Foto 1 de Ico' })).toBeTruthy();
  });

  it('no sube lo que no es imagen ni pesa más de 5 MB, y explica por qué', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const http = await setup([]);
    const input = document.querySelector<HTMLInputElement>('input[type=file]');

    await user.upload(input as HTMLInputElement, file('notas.txt', 'text/plain'));
    expect(await screen.findByText('Ese fichero no es una imagen JPEG, PNG o WebP.')).toBeTruthy();
    await user.upload(
      input as HTMLInputElement,
      file('enorme.png', 'image/png', 5 * 1024 * 1024 + 1),
    );
    expect(await screen.findByText('La foto pesa más de 5 MB.')).toBeTruthy();
    http.expectNone((req) => req.method === 'POST');
  });

  it('muestra el error del servidor al subir', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const http = await setup([]);
    const input = document.querySelector<HTMLInputElement>('input[type=file]');
    await user.upload(input as HTMLInputElement, file('falsa.jpg', 'image/jpeg'));

    (await vi.waitFor(() => http.expectOne((req) => req.method === 'POST'))).flush(
      problem(400, 'validation_failed', [{ path: 'file', code: 'invalid_image' }]),
      { status: 400, statusText: 'Bad Request' },
    );
    expect(await screen.findByText('La imagen está dañada y no se puede abrir.')).toBeTruthy();
  });

  it('borra una foto tras confirmarlo', async () => {
    const user = userEvent.setup();
    const http = await setup();
    await user.click(await screen.findByRole('button', { name: 'Borrar la foto 1' }));
    await user.click(await screen.findByRole('button', { name: 'Borrar' }));

    const request = await vi.waitFor(() => http.expectOne(`${PHOTOS_URL}/${aPhoto(1).id}`));
    expect(request.request.method).toBe('DELETE');
    request.flush(null, { status: 204, statusText: 'No Content' });
    expect(await screen.findByText('Aún no hay fotos de este ítem.')).toBeTruthy();
  });
});
