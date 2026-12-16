import { copyFile, mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { createWorker, OEM, PSM, type Worker } from 'tesseract.js';
import { err, ok, type Result } from '../../../../shared-kernel/domain/result.js';
import type {
  TextRecognitionFailure,
  TextRecognizer,
} from '../../application/ports/text-recognizer.js';
import type { RecognizedLine } from '../../domain/cover-text.js';

/** Idiomas del OCR: las portadas que se venden aquí vienen en inglés o en español. */
const LANGUAGES = ['eng', 'spa'] as const;
/** Lado mayor de la imagen que se pasa al OCR: más no mejora la lectura y cuesta CPU. */
const OCR_MAX_SIDE = 1600;
/** Tope de píxeles al decodificar (protege de «bombas» de descompresión). */
const MAX_INPUT_PIXELS = 40_000_000;

export interface TesseractOptions {
  /** Tiempo máximo de un reconocimiento; pasado, se da el OCR por no disponible. */
  readonly timeoutMs: number;
}

interface WorkerHandle {
  readonly worker: Worker;
  readonly dataDir: string;
}

const require = createRequire(import.meta.url);

/**
 * Copia los modelos de idioma (paquetes `@tesseract.js-data/*`, sin red) a una carpeta
 * temporal: tesseract.js lee todos los idiomas de una misma carpeta.
 */
async function prepareLanguageData(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'gc-tessdata-'));
  for (const lang of LANGUAGES) {
    const file = `${lang}.traineddata.gz`;
    await copyFile(
      require.resolve(`@tesseract.js-data/${lang}/4.0.0_best_int/${file}`),
      join(dir, file),
    );
  }
  return dir;
}

/**
 * OCR con Tesseract (tesseract.js, WebAssembly) dentro de nuestro servidor: la foto no sale
 * de él. Antes de leer, Sharp aplica la orientación EXIF, reduce la imagen y la pasa a grises
 * con el contraste estirado, que es lo que mejor lee Tesseract. Un único worker, creado la
 * primera vez que hace falta, atiende las peticiones en cola.
 */
export class TesseractTextRecognizer implements TextRecognizer {
  private handle: Promise<WorkerHandle> | null = null;

  constructor(private readonly options: TesseractOptions) {}

  async recognize(
    image: Uint8Array,
  ): Promise<Result<readonly RecognizedLine[], TextRecognitionFailure>> {
    const prepared = await this.prepare(image);
    if (!prepared) return err('invalid_image');
    try {
      const { worker } = await this.worker();
      const recognition = worker.recognize(prepared, {}, { blocks: true, text: false });
      const result = await withTimeout(recognition, this.options.timeoutMs);
      if (!result) {
        // Un worker atascado no debe bloquear las siguientes: se descarta y se crea otro.
        await this.close();
        return err('unavailable');
      }
      return ok(linesOf(result.data.blocks ?? []));
    } catch {
      await this.close();
      return err('unavailable');
    }
  }

  /** NestJS lo llama al apagar la aplicación. */
  async onApplicationShutdown(): Promise<void> {
    await this.close();
  }

  /** Apaga el worker y borra los modelos temporales. */
  async close(): Promise<void> {
    const handle = this.handle;
    this.handle = null;
    if (!handle) return;
    const { worker, dataDir } = await handle.catch(() => ({ worker: null, dataDir: null }));
    await worker?.terminate().catch(() => undefined);
    if (dataDir) await rm(dataDir, { recursive: true, force: true }).catch(() => undefined);
  }

  private async prepare(image: Uint8Array): Promise<Buffer | null> {
    try {
      return await sharp(image, { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' })
        .rotate()
        .resize({
          width: OCR_MAX_SIDE,
          height: OCR_MAX_SIDE,
          fit: 'inside',
          withoutEnlargement: true,
        })
        .greyscale()
        .normalise()
        .png()
        .toBuffer();
    } catch {
      return null;
    }
  }

  private worker(): Promise<WorkerHandle> {
    this.handle ??= (async () => {
      const dataDir = await prepareLanguageData();
      const worker = await createWorker([...LANGUAGES], OEM.LSTM_ONLY, {
        langPath: dataDir,
        gzip: true,
        cacheMethod: 'none',
      });
      // Las portadas mezclan bloques sueltos de texto: «texto disperso» encuentra más.
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
      return { worker, dataDir };
    })();
    this.handle.catch(() => {
      this.handle = null;
    });
    return this.handle;
  }
}

interface OcrBlock {
  readonly paragraphs: readonly {
    readonly lines: readonly {
      readonly text: string;
      readonly confidence: number;
      readonly bbox: { readonly y0: number; readonly y1: number };
    }[];
  }[];
}

function linesOf(blocks: readonly OcrBlock[]): RecognizedLine[] {
  return blocks.flatMap((block) =>
    block.paragraphs.flatMap((paragraph) =>
      paragraph.lines
        .map((line) => ({
          text: line.text.trim(),
          confidence: Math.max(0, Math.min(100, line.confidence)),
          height: Math.max(0, line.bbox.y1 - line.bbox.y0),
          top: Math.max(0, line.bbox.y0),
        }))
        .filter((line) => line.text !== '' && line.height > 0),
    ),
  );
}

async function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      resolve(null);
    }, ms);
  });
  try {
    return await Promise.race([promise, timeout]);
  } finally {
    clearTimeout(timer);
  }
}
