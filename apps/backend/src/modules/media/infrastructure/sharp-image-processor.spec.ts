import sharp from 'sharp';
import { SharpImageProcessor } from './sharp-image-processor.js';

/** JPEG de prueba con EXIF (cámara, GPS) y orientación girada 90°. */
async function photoWithExif(width: number, height: number): Promise<Uint8Array> {
  const data = await sharp({
    create: { width, height, channels: 3, background: { r: 200, g: 80, b: 40 } },
  })
    .jpeg()
    .withMetadata({ orientation: 6 })
    .withExifMerge({
      IFD0: { Make: 'CamaraSecreta', Model: 'X100' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '40/1 25/1 0/1' },
    })
    .toBuffer();
  return new Uint8Array(data);
}

describe('SharpImageProcessor', () => {
  const processor = new SharpImageProcessor();

  it('vuelve a codificar en WebP sin EXIF ni ubicación y aplica la orientación', async () => {
    const input = await photoWithExif(400, 200);
    expect((await sharp(input).metadata()).exif).toBeDefined();
    expect(Buffer.from(input).includes('CamaraSecreta')).toBe(true);

    const output = await processor.process(input);

    expect(output).not.toBeNull();
    if (!output) return;
    const meta = await sharp(output.bytes).metadata();
    expect(meta.format).toBe('webp');
    expect(meta.exif).toBeUndefined();
    expect(meta.xmp).toBeUndefined();
    expect(Buffer.from(output.bytes).includes('CamaraSecreta')).toBe(false);
    // Orientación 6: la foto apaisada pasa a vertical.
    expect({ width: output.width, height: output.height }).toEqual({ width: 200, height: 400 });
    expect(output.contentType).toBe('image/webp');
  });

  it('reduce las fotos grandes a 2048 px por el lado mayor, sin ampliar las pequeñas', async () => {
    const big = new Uint8Array(
      await sharp({ create: { width: 4000, height: 1000, channels: 3, background: '#fff' } })
        .png()
        .toBuffer(),
    );
    expect(await processor.process(big)).toMatchObject({ width: 2048, height: 512 });
  });

  it('devuelve null si la imagen está corrupta', async () => {
    const truncated = (await photoWithExif(64, 64)).slice(0, 40);
    expect(await processor.process(truncated)).toBeNull();
  });
});
