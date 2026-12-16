import sharp from 'sharp';
import type { TextRecognizer } from '../application/ports/text-recognizer.js';

/** Portada de prueba: un título grande sobre fondo oscuro y la marca de la plataforma. */
export const COVER_TEXT_LINES = ['SHADOW OF THE', 'COLOSSUS'] as const;

export async function renderTestCover(): Promise<Uint8Array> {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="800">
    <rect width="100%" height="100%" fill="#2b2238"/>
    <text x="40" y="70" font-size="30" font-family="sans-serif" fill="#ddd">PlayStation 2</text>
    <text x="40" y="330" font-size="64" font-family="sans-serif" font-weight="bold" fill="#fff">${COVER_TEXT_LINES[0]}</text>
    <text x="40" y="420" font-size="72" font-family="sans-serif" font-weight="bold" fill="#fc3">${COVER_TEXT_LINES[1]}</text>
  </svg>`;
  return new Uint8Array(await sharp(Buffer.from(svg)).jpeg({ quality: 90 }).toBuffer());
}

/**
 * Batería de contrato de `TextRecognizer`: la cumplen el fake y el adaptador de Tesseract.
 * `create` recibe las líneas que debería leer, para que el fake pueda simularlas.
 */
export function textRecognizerContract(
  name: string,
  create: (expectedLines: readonly string[]) => TextRecognizer,
  timeoutMs = 5_000,
): void {
  describe(`TextRecognizer (${name})`, () => {
    it(
      'lee las líneas de texto de una foto, con su alto y su posición',
      async () => {
        const recognizer = create([...COVER_TEXT_LINES]);
        const result = await recognizer.recognize(await renderTestCover());

        expect(result.ok).toBe(true);
        const lines = result.ok ? result.value : [];
        const texts = lines.map((line) => line.text.toUpperCase());
        for (const expected of COVER_TEXT_LINES) expect(texts).toContain(expected);
        for (const line of lines) {
          expect(line.confidence).toBeGreaterThanOrEqual(0);
          expect(line.confidence).toBeLessThanOrEqual(100);
          expect(line.height).toBeGreaterThan(0);
          expect(line.top).toBeGreaterThanOrEqual(0);
        }
      },
      timeoutMs,
    );

    it('rechaza lo que no es una imagen', async () => {
      const recognizer = create([]);
      const result = await recognizer.recognize(new TextEncoder().encode('no soy una imagen'));

      expect(result.ok ? null : result.error).toBe('invalid_image');
    });
  });
}
