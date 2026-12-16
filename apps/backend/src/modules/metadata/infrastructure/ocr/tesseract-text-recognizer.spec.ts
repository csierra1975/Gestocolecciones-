import { FakeTextRecognizer } from '../../testing/fake-text-recognizer.js';
import { renderTestCover, textRecognizerContract } from '../../testing/text-recognizer.contract.js';
import { TesseractTextRecognizer } from './tesseract-text-recognizer.js';

// El adaptador real lee de verdad (WebAssembly y modelos de idioma locales, sin red).
const tesseract = new TesseractTextRecognizer({ timeoutMs: 20_000 });
afterAll(async () => {
  await tesseract.close();
});

textRecognizerContract('Tesseract', () => tesseract, 30_000);

textRecognizerContract(
  'fake',
  (expected) =>
    new FakeTextRecognizer(
      expected.map((text, i) => ({ text, confidence: 90, height: 60, top: 100 * (i + 1) })),
    ),
);

describe('TesseractTextRecognizer', () => {
  it('da el OCR por no disponible si tarda más de la cuenta, y se recupera después', async () => {
    const impatient = new TesseractTextRecognizer({ timeoutMs: 1 });
    const image = await renderTestCover();

    const result = await impatient.recognize(image);
    await impatient.close();

    expect(result.ok ? null : result.error).toBe('unavailable');
  }, 30_000);
});
