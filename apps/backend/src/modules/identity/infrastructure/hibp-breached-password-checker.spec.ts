import { Logger } from '@nestjs/common';
import { HIBP_RANGE_URL, HibpBreachedPasswordChecker } from './hibp-breached-password-checker.js';

// SHA-1 de "password1234": E6B6AFBD6D76BB5D2041542D7D2E3FAC5BB05593
const PREFIX = 'E6B6A';
const SUFFIX = 'FBD6D76BB5D2041542D7D2E3FAC5BB05593';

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
    const { fetch } = fakeFetch(`0018A45C4D1DEF81644B54AB7F969B88D65:1\r\n${SUFFIX}:240\r\n`);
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
