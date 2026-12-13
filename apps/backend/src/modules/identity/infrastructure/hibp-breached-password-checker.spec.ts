import { createHash } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { HIBP_RANGE_URL, HibpBreachedPasswordChecker } from './hibp-breached-password-checker.js';

// nosemgrep: ajinabraham.njsscan.crypto.crypto_node.node_sha1
const DIGEST = createHash('sha1').update('password1234').digest('hex').toUpperCase();
const PREFIX = DIGEST.slice(0, 5);
const SUFFIX = DIGEST.slice(5);

function fakeFetch(body: string, status = 200) {
  const calls: { url: string; init: RequestInit | undefined }[] = [];
  const fn: typeof fetch = (input, init) => {
    calls.push({ url: input instanceof Request ? input.url : input.toString(), init });
    return Promise.resolve(new Response(body, { status }));
  };
  return { fetch: fn, calls };
}

describe('HibpBreachedPasswordChecker', () => {
  beforeAll(() => {
    vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  it('envía solo el prefijo de 5 caracteres del SHA-1 y pide relleno', async () => {
    const { fetch, calls } = fakeFetch('');
    await new HibpBreachedPasswordChecker({ fetch }).isBreached('password1234');

    expect(calls[0]?.url).toBe(`${HIBP_RANGE_URL}${PREFIX}`);
    expect(calls[0]?.init?.headers).toMatchObject({ 'Add-Padding': 'true' });
    expect(JSON.stringify(calls)).not.toContain('password1234');
    expect(JSON.stringify(calls)).not.toContain(SUFFIX);
  });

  it('detecta una contraseña filtrada', async () => {
    const other = 'F'.repeat(SUFFIX.length);
    const { fetch } = fakeFetch(`${other}:1\r\n${SUFFIX}:240\r\n`);
    expect(await new HibpBreachedPasswordChecker({ fetch }).isBreached('password1234')).toBe(true);
  });

  it('ignora las líneas de relleno con 0 apariciones', async () => {
    const { fetch } = fakeFetch(`${SUFFIX}:0\r\n`);
    expect(await new HibpBreachedPasswordChecker({ fetch }).isBreached('password1234')).toBe(false);
  });

  it('deja pasar la contraseña si el servicio responde con error', async () => {
    const { fetch } = fakeFetch('', 503);
    expect(await new HibpBreachedPasswordChecker({ fetch }).isBreached('password1234')).toBe(false);
  });

  it('deja pasar la contraseña si el servicio no responde', async () => {
    const failing = (() => Promise.reject(new Error('timeout'))) as typeof fetch;
    expect(
      await new HibpBreachedPasswordChecker({ fetch: failing }).isBreached('password1234'),
    ).toBe(false);
  });
});
