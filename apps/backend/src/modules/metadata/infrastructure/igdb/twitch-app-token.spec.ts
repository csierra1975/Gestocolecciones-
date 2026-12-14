import { FixedClock } from '../../../../shared-kernel/testing/fixed-clock.js';
import type { HttpFetch } from '../http/allowlisted-fetch.js';
import { TwitchAppToken } from './twitch-app-token.js';

describe('TwitchAppToken', () => {
  function setup(status = 200) {
    let requests = 0;
    const http: HttpFetch = (_url, init) => {
      requests++;
      expect(typeof init.body === 'string' ? init.body : '').toContain(
        'grant_type=client_credentials',
      );
      return Promise.resolve(
        Response.json(
          { access_token: `token-${String(requests)}`, expires_in: 3600, token_type: 'bearer' },
          { status },
        ),
      );
    };
    const clock = new FixedClock(new Date('2026-01-01T00:00:00Z'));
    return {
      token: new TwitchAppToken('id', 'secret', http, clock, 1_000),
      clock,
      count: () => requests,
    };
  }

  it('reutiliza el token hasta poco antes de caducar y comparte la renovación', async () => {
    const { token, clock, count } = setup();

    expect(await Promise.all([token.get(), token.get()])).toEqual(['token-1', 'token-1']);
    clock.advance(3_500_000);
    expect(await token.get()).toBe('token-1');
    clock.advance(60_000);
    expect(await token.get()).toBe('token-2');
    expect(count()).toBe(2);
  });

  it('pide uno nuevo tras invalidarlo', async () => {
    const { token } = setup();
    await token.get();
    token.invalidate();
    expect(await token.get()).toBe('token-2');
  });

  it('falla si Twitch rechaza las credenciales', async () => {
    await expect(setup(400).token.get()).rejects.toThrow(/400/);
  });
});
