import { COVER_PHOTO_MAX_BYTES } from '@gestocolecciones/contracts';
import { reducePhoto } from './reduce-photo';

describe('reducePhoto', () => {
  // jsdom no sabe decodificar imágenes (no hay createImageBitmap): se prueba la alternativa.
  it('sin reducción en el navegador, envía tal cual una foto que ya cumple los límites', async () => {
    const photo = new File([new Uint8Array([0xff, 0xd8, 0xff])], 'p.jpg', { type: 'image/jpeg' });

    expect(await reducePhoto(photo)).toBe(photo);
  });

  it('descarta lo que no puede enviar: otro tipo o demasiado grande', async () => {
    const heic = new File([new Uint8Array(10)], 'p.heic', { type: 'image/heic' });
    const huge = new File([new Uint8Array(COVER_PHOTO_MAX_BYTES + 1)], 'p.jpg', {
      type: 'image/jpeg',
    });

    expect(await reducePhoto(heic)).toBeNull();
    expect(await reducePhoto(huge)).toBeNull();
  });
});
