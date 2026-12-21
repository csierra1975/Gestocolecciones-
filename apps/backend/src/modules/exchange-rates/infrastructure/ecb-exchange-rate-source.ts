import { XMLParser } from 'fast-xml-parser';
import { SyntaxValidator } from 'fast-xml-validator';
import { z } from 'zod';
import type {
  ExchangeRateSource,
  PublishedRates,
} from '../application/ports/exchange-rate-ports.js';

/** Tipos de referencia diarios del BCE: públicos, gratuitos y sin clave (ADR 071). */
export const ECB_DAILY_URL = 'https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';

/** Firma mínima de `fetch` (se sustituye en los tests: ninguno llama a la red). */
export type HttpFetch = (url: string, init: RequestInit) => Promise<Response>;

export interface EcbExchangeRateSourceOptions {
  readonly timeoutMs: number;
  /** El fichero real ronda 1,5 KB: cualquier cosa mucho mayor es un error. */
  readonly maxBytes?: number;
  readonly fetch?: HttpFetch;
}

export class ExchangeRateSourceError extends Error {
  constructor(readonly code: string) {
    super(`Tipos del BCE no disponibles: ${code}`);
    this.name = 'ExchangeRateSourceError';
  }
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '',
  parseTagValue: false,
  parseAttributeValue: false,
  removeNSPrefix: true,
  processEntities: false,
  isArray: (name, path) => path === 'Envelope.Cube.Cube.Cube',
});

const rateSchema = z.object({ currency: z.string().max(3), rate: z.string().max(24) });
const envelopeSchema = z.object({
  Envelope: z.object({
    Cube: z.object({
      Cube: z.object({
        time: z.string().max(10),
        Cube: z.array(rateSchema).min(1).max(200),
      }),
    }),
  }),
});

/** Interpreta el XML del BCE. Lanza `ExchangeRateSourceError` si no tiene la forma esperada. */
export function parseEcbDaily(xml: string): PublishedRates {
  let document: unknown;
  try {
    SyntaxValidator.validate(xml);
    document = parser.parse(xml);
  } catch {
    throw new ExchangeRateSourceError('ecb_invalid_xml');
  }
  const parsed = envelopeSchema.safeParse(document);
  if (!parsed.success) throw new ExchangeRateSourceError('ecb_unexpected_format');
  const day = parsed.data.Envelope.Cube.Cube;
  return { date: day.time, rates: day.Cube };
}

/**
 * Descarga los tipos del día desde una URL fija del BCE: solo HTTPS, sin redirecciones, con
 * tiempo y tamaño máximos. Lo descargado se valida antes de usarlo.
 */
export class EcbExchangeRateSource implements ExchangeRateSource {
  readonly source = 'ecb';

  constructor(private readonly options: EcbExchangeRateSourceOptions) {}

  async latest(): Promise<PublishedRates> {
    const { timeoutMs, maxBytes = 64 * 1024, fetch: http = fetch } = this.options;
    let response: Response;
    try {
      response = await http(ECB_DAILY_URL, {
        method: 'GET',
        redirect: 'error',
        signal: AbortSignal.timeout(timeoutMs),
        headers: { accept: 'application/xml, text/xml' },
      });
    } catch {
      throw new ExchangeRateSourceError('ecb_network_error');
    }
    if (response.status !== 200) throw new ExchangeRateSourceError('ecb_http_status');
    const declared = Number(response.headers.get('content-length'));
    if (Number.isFinite(declared) && declared > maxBytes) {
      throw new ExchangeRateSourceError('ecb_too_large');
    }
    const body = await response.text();
    if (Buffer.byteLength(body) > maxBytes) throw new ExchangeRateSourceError('ecb_too_large');
    return parseEcbDaily(body);
  }
}
