import {
  ECB_DAILY_URL,
  EcbExchangeRateSource,
  ExchangeRateSourceError,
  parseEcbDaily,
  type HttpFetch,
} from './ecb-exchange-rate-source.js';

// Respuesta grabada de eurofxref-daily.xml (recortada a unas pocas monedas).
const DAILY_XML = `<?xml version="1.0" encoding="UTF-8"?>
<gesmes:Envelope xmlns:gesmes="http://www.gesmes.org/xml/2002-08-01" xmlns="http://www.ecb.int/vocabulary/2002-08-01/eurofxref">
	<gesmes:subject>Reference rates</gesmes:subject>
	<gesmes:Sender>
		<gesmes:name>European Central Bank</gesmes:name>
	</gesmes:Sender>
	<Cube>
		<Cube time='2026-12-16'>
			<Cube currency='USD' rate='1.0523'/>
			<Cube currency='JPY' rate='162.45'/>
			<Cube currency='GBP' rate='0.85733'/>
		</Cube>
	</Cube>
</gesmes:Envelope>`;

const ONE_RATE_XML = DAILY_XML.replace(/\s*<Cube currency='(JPY|GBP)'[^>]*\/>/g, '');

const networkDown: HttpFetch = () => Promise.reject(new TypeError('fetch failed'));

const respond =
  (body: string, init: ResponseInit = {}): HttpFetch =>
  () =>
    Promise.resolve(new Response(body, { status: 200, ...init }));

describe('parseEcbDaily', () => {
  it('lee la fecha y los tipos del día', () => {
    expect(parseEcbDaily(DAILY_XML)).toEqual({
      date: '2026-12-16',
      rates: [
        { currency: 'USD', rate: '1.0523' },
        { currency: 'JPY', rate: '162.45' },
        { currency: 'GBP', rate: '0.85733' },
      ],
    });
  });

  it('con una sola moneda también devuelve una lista', () => {
    expect(parseEcbDaily(ONE_RATE_XML).rates).toEqual([{ currency: 'USD', rate: '1.0523' }]);
  });

  it.each([
    ['no es XML', 'hola <'],
    ['otra forma', '<feed><entry/></feed>'],
  ])('rechaza lo que %s', (_, xml) => {
    expect(() => parseEcbDaily(xml)).toThrow(ExchangeRateSourceError);
  });
});

describe('EcbExchangeRateSource', () => {
  it('pide la URL fija del BCE sin seguir redirecciones', async () => {
    const calls: { url: string; init: RequestInit }[] = [];
    const source = new EcbExchangeRateSource({
      timeoutMs: 1000,
      fetch: (url, init) => {
        calls.push({ url, init });
        return Promise.resolve(new Response(DAILY_XML));
      },
    });

    expect((await source.latest()).date).toBe('2026-12-16');
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe(ECB_DAILY_URL);
    expect(calls[0]?.init.redirect).toBe('error');
  });

  it.each([
    ['un estado distinto de 200', respond('', { status: 503 }), 'ecb_http_status'],
    ['una respuesta demasiado grande', respond('x'.repeat(200)), 'ecb_too_large'],
    ['un fallo de red', networkDown, 'ecb_network_error'],
  ])('falla con %s', async (_, http, code) => {
    const source = new EcbExchangeRateSource({ timeoutMs: 1000, maxBytes: 100, fetch: http });
    await expect(source.latest()).rejects.toMatchObject({ code });
  });
});
