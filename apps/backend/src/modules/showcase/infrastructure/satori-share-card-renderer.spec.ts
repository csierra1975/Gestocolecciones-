import sharp from 'sharp';
import { CARD_HEIGHT, CARD_WIDTH, SatoriShareCardRenderer } from './satori-share-card-renderer.js';

describe('SatoriShareCardRenderer', () => {
  it('dibuja un PNG de 1200×630 con las fuentes del paquete', async () => {
    const png = await new SatoriShareCardRenderer().render(
      {
        kind: 'item',
        title: 'Chrono Trigger — edición «coleccionista» con ñ',
        subtitle: 'Mi estantería retro',
        owner: 'Ada',
        itemCount: null,
        tone: 'grape',
      },
      'es',
    );
    const meta = await sharp(png).metadata();
    expect(meta.format).toBe('png');
    expect(meta.width).toBe(CARD_WIDTH);
    expect(meta.height).toBe(CARD_HEIGHT);
  });
});
