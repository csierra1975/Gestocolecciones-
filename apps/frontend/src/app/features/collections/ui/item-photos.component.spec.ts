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
  component: null,
  defects: [] as string[],
});

/** La galería dentro de una página con su diálogo de confirmación, como en la ficha. */
@Component({
  imports: [ItemPhotosComponent, ConfirmDialogModule],
  providers: [ConfirmationService],
  template: `<app-item-photos
      collectionId="${COLLECTION_ID}"
      itemId="${ITEM_ID}"
      itemTitle="Ico"
      [components]="components"
      [defects]="defects"
    /><p-confirmdialog />`,
})
class HostComponent {
  protected readonly components = [
    { value: 'box', labelKey: 'collectionTypes.videogames.condition.components.box' },
    { value: 'manual', labelKey: 'collectionTypes.videogames.condition.components.manual' },
  ];
  protected readonly defects = [
    { value: 'sun_fade', labelKey: 'collectionTypes.videogames.condition.defects.sun_fade' },
    { value: 'scratches', labelKey: 'collectionTypes.videogames.condition.defects.scratches' },
  ];
}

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

    const input = document.querySelector<HTMLInputElement>('input[type=file]:not([capture])');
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
    const input = document.querySelector<HTMLInputElement>('input[type=file]:not([capture])');

    await user.upload(input as HTMLInputElement, file('notas.txt', 'text/plain'));
    expect(await screen.findByText('Ese fichero no es una imagen JPEG, PNG o WebP.')).toBeTruthy();
    await user.upload(
      input as HTMLInputElement,
      file('enorme.png', 'image/png', 5 * 1024 * 1024 + 1),
    );
    expect(await screen.findByText('La foto pesa más de 5 MB.')).toBeTruthy();
    http.expectNone((req) => req.method === 'POST');
  });

  it('deja elegir entre hacer la foto con la cámara trasera o tomarla de la galería', async () => {
    const user = userEvent.setup();
    const http = await setup([]);
    const camera = document.querySelector<HTMLInputElement>('input[capture=environment]');
    const gallery = document.querySelector<HTMLInputElement>('input[type=file]:not([capture])');
    if (!camera || !gallery) throw new Error('faltan los selectores');
    const openCamera = vi.spyOn(camera, 'click');
    const openGallery = vi.spyOn(gallery, 'click');

    await user.click(screen.getByText('Elegir de la galería'));
    expect(openGallery).toHaveBeenCalledOnce();
    expect(openCamera).not.toHaveBeenCalled();
    expect(gallery.multiple).toBe(true);

    await user.click(screen.getByText('Hacer foto'));
    expect(openCamera).toHaveBeenCalledOnce();

    const shot = file('foto.jpg', 'image/jpeg');
    await user.upload(camera, shot);
    const request = await vi.waitFor(() => http.expectOne((req) => req.method === 'POST'));
    expect(request.request.body).toBe(shot);
    request.flush(aPhoto(3));
    expect(await screen.findByRole('img', { name: 'Foto 1 de Ico' })).toBeTruthy();
  });

  describe('reducción en el dispositivo', () => {
    const drawImage = vi.fn();
    const reduced = new Blob([new Uint8Array(100)], { type: 'image/jpeg' });

    beforeEach(() => {
      drawImage.mockClear();
      vi.stubGlobal(
        'createImageBitmap',
        vi.fn().mockResolvedValue({ width: 4000, height: 3000, close: vi.fn() }),
      );
      vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
        drawImage,
        fillRect: vi.fn(),
      } as unknown as RenderingContext);
      vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((done) => {
        done(reduced);
      });
    });
    afterEach(() => {
      vi.unstubAllGlobals();
      vi.restoreAllMocks();
    });

    async function uploaded(photo: File): Promise<unknown> {
      const http = await setup([]);
      const camera = document.querySelector<HTMLInputElement>('input[capture]');
      await userEvent.upload(camera as HTMLInputElement, photo);
      const request = await vi.waitFor(() => http.expectOne((req) => req.method === 'POST'));
      request.flush(aPhoto(3));
      return request.request.body;
    }

    it.each([
      ['un PNG', file('captura.png', 'image/png', 1000)],
      ['una foto de más de 5 MB', file('grande.jpg', 'image/jpeg', 5 * 1024 * 1024 + 1)],
    ])('sube %s como JPEG reducido', async (_, photo) => {
      expect(await uploaded(photo)).toBe(reduced);
      expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1600, 1200);
    });

    it('sube el original si ya ocupaba menos que el reducido', async () => {
      const small = file('mini.jpg', 'image/jpeg', 50);
      expect(await uploaded(small)).toBe(small);
    });
  });

  it('avisa si se eligen más fotos de las que caben y sube las que sí', async () => {
    const http = await setup(Array.from({ length: 11 }, (_, i) => aPhoto(i)));
    const gallery = document.querySelector<HTMLInputElement>('input[type=file]:not([capture])');
    await userEvent.upload(gallery as HTMLInputElement, [
      file('a.jpg', 'image/jpeg'),
      file('b.jpg', 'image/jpeg'),
    ]);
    (await vi.waitFor(() => http.expectOne((req) => req.method === 'POST'))).flush(aPhoto(12));
    expect(await screen.findByText('Un ítem puede tener como mucho 12 fotos.')).toBeTruthy();
    http.expectNone((req) => req.method === 'POST');
  });

  it('muestra el error del servidor al subir', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const http = await setup([]);
    const input = document.querySelector<HTMLInputElement>('input[type=file]:not([capture])');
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

  it('marca el componente y los defectos de una foto y los enseña en su pie', async () => {
    const http = await setup([aPhoto(1)]);
    await userEvent.click(await screen.findByRole('button', { name: 'Marcar la foto 1' }));
    await userEvent.selectOptions(screen.getByLabelText('Qué enseña'), 'Caja');
    await userEvent.click(screen.getByLabelText('Decoloración por sol'));
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    const req = await vi.waitFor(() =>
      http.expectOne((r) => r.method === 'PATCH' && r.url === `${PHOTOS_URL}/${aPhoto(1).id}`),
    );
    expect(req.request.body).toEqual({ component: 'box', defects: ['sun_fade'] });
    req.flush({ ...aPhoto(1), component: 'box', defects: ['sun_fade'] });
    await vi.waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull();
    });
    expect(document.querySelector('.photo__caption strong')?.textContent).toBe('Caja');
    expect(document.querySelector('.photo__defect')?.textContent).toBe('Decoloración por sol');
    expect(screen.queryByRole('button', { name: 'Guardar' })).toBeNull();
  });

  it('si no se puede guardar la marca, lo dice y deja el formulario abierto', async () => {
    const http = await setup([aPhoto(1)]);
    await userEvent.click(await screen.findByRole('button', { name: 'Marcar la foto 1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Guardar' }));
    (await vi.waitFor(() => http.expectOne((r) => r.method === 'PATCH'))).flush(
      problem(500, 'internal_error'),
      {
        status: 500,
        statusText: 'Server Error',
      },
    );
    expect(await screen.findByText(/No se ha podido guardar la marca/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeTruthy();
  });
});
