import { allowlistedFetch, HostNotAllowedError, type HttpFetch } from './allowlisted-fetch.js';

describe('allowlistedFetch', () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const inner: HttpFetch = (url, init) => {
    calls.push({ url, init });
    return Promise.resolve(new Response('ok'));
  };
  const http = allowlistedFetch(['api.igdb.com'], inner);

  it('deja pasar HTTPS a los hosts permitidos, sin seguir redirecciones', async () => {
    await http('https://API.igdb.com/v4/games', { method: 'POST' });
    expect(calls.at(-1)).toEqual({
      url: 'https://api.igdb.com/v4/games',
      init: { method: 'POST', redirect: 'error' },
    });
  });

  it.each([
    'https://evil.example.com/',
    'http://api.igdb.com/v4/games',
    'https://api.igdb.com.evil.com/',
  ])('rechaza %s', async (url) => {
    await expect(http(url, {})).rejects.toBeInstanceOf(HostNotAllowedError);
  });
});
