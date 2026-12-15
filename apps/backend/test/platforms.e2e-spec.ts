import { platformListSchema } from '@gestocolecciones/contracts';
import { signInAs } from './support/auth.js';
import { createTestApp, type TestApp } from './support/test-app.js';

describe('Catálogo de plataformas (e2e)', () => {
  let t: TestApp;

  beforeAll(async () => {
    t = await createTestApp();
  });

  afterAll(async () => {
    await t.close();
  });

  it('es público: las vistas públicas lo usan sin cuenta', async () => {
    const res = await t.app.inject({ method: 'GET', url: '/api/v1/platforms' });
    expect(res.statusCode).toBe(200);
  });

  it('lista las plataformas ordenadas y cacheables por el navegador', async () => {
    const headers = await signInAs(t, {
      id: '00000000-0000-7000-8000-000000000001',
      email: 'ada@example.com',
    });
    const res = await t.app.inject({ method: 'GET', url: '/api/v1/platforms', headers });
    expect(res.statusCode).toBe(200);
    expect(res.headers['cache-control']).toBe('public, max-age=3600');
    const body = platformListSchema.parse(res.json());
    expect(body.items.map((p) => p.slug)).toEqual(['gb', 'switch', 'ps2']);
    expect(body.items[2]).toEqual({
      id: '01940000-0000-7000-8000-000000000202',
      slug: 'ps2',
      name: 'PlayStation 2',
      manufacturer: 'Sony',
      generation: 6,
      platformType: 'console',
    });
  });
});
