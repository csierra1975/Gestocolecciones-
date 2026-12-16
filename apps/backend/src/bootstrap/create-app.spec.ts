import { loadConfig } from '../config/env.schema.js';
import { createFastifyAdapter } from './create-app.js';

const baseEnv = {
  NODE_ENV: 'development',
  CORS_ORIGINS: 'http://localhost:4200',
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
};

/** IP del cliente que ve Fastify para una petición que llega con `x-forwarded-for`. */
async function clientIp(trustProxy: string | undefined, forwardedFor: string): Promise<string> {
  const adapter = createFastifyAdapter(loadConfig({ ...baseEnv, TRUST_PROXY: trustProxy }));
  const fastify = adapter.getInstance();
  fastify.get('/ip', (request) => ({ ip: request.ip }));
  try {
    const response = await fastify.inject({
      method: 'GET',
      url: '/ip',
      headers: { 'x-forwarded-for': forwardedFor },
    });
    return response.json<{ ip: string }>().ip;
  } finally {
    await fastify.close();
  }
}

describe('createFastifyAdapter: proxies de confianza', () => {
  it('sin proxies de confianza ignora x-forwarded-for', async () => {
    expect(await clientIp(undefined, '203.0.113.7')).toBe('127.0.0.1');
  });

  it('con un salto toma solo la IP que añadió el proxy, no las que mande el cliente', async () => {
    expect(await clientIp('1', '198.51.100.1, 203.0.113.7')).toBe('203.0.113.7');
  });

  it('con dos saltos atraviesa los dos proxies', async () => {
    expect(await clientIp('2', '198.51.100.1, 203.0.113.7')).toBe('198.51.100.1');
  });

  it('con una lista confía solo en esas direcciones', async () => {
    expect(await clientIp('127.0.0.1', '203.0.113.7')).toBe('203.0.113.7');
    expect(await clientIp('10.0.0.0/8', '203.0.113.7')).toBe('127.0.0.1');
  });
});
