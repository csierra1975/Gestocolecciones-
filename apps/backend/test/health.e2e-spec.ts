import type { NestFastifyApplication } from '@nestjs/platform-fastify';
import {
  healthReportSchema,
  livenessSchema,
  problemDetailsSchema,
} from '@gestocolecciones/contracts';
import { FakeHealthIndicator } from '../src/modules/health/testing/fake-health-indicator.js';
import { createTestApp } from './support/test-app.js';

describe('API /api/v1 (e2e)', () => {
  let app: NestFastifyApplication;
  const redis = new FakeHealthIndicator('redis');

  beforeAll(async () => {
    ({ app } = await createTestApp({ indicators: [new FakeHealthIndicator('database'), redis] }));
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    redis.behaviour = 'up';
  });

  it('GET /health responde liveness según el contrato', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/health' });
    expect(res.statusCode).toBe(200);
    expect(livenessSchema.parse(res.json()).status).toBe('up');
  });

  it('GET /health/ready responde 200 si las dependencias están arriba', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/health/ready' });
    expect(res.statusCode).toBe(200);
    const body = healthReportSchema.parse(res.json());
    expect(body.components.map((c) => c.name)).toEqual(['database', 'redis']);
  });

  it('GET /health/ready responde 503 si una dependencia cae', async () => {
    redis.behaviour = 'down';
    const res = await app.inject({ method: 'GET', url: '/api/v1/health/ready' });
    expect(res.statusCode).toBe(503);
    expect(res.json()).toMatchObject({ status: 'down' });
  });

  it('propaga el id de correlación recibido', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/health',
      headers: { 'x-request-id': 'trace-42' },
    });
    expect(res.headers['x-request-id']).toBe('trace-42');
  });

  it('añade cabeceras de seguridad', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/health' });
    expect(res.headers['x-content-type-options']).toBe('nosniff');
    expect(res.headers['strict-transport-security']).toContain('max-age=31536000');
    expect(res.headers['content-security-policy']).toContain("default-src 'none'");
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('solo permite CORS al origen del frontend', async () => {
    const allowed = await app.inject({
      method: 'GET',
      url: '/api/v1/health',
      headers: { origin: 'http://localhost:4200' },
    });
    expect(allowed.headers['access-control-allow-origin']).toBe('http://localhost:4200');

    const denied = await app.inject({
      method: 'GET',
      url: '/api/v1/health',
      headers: { origin: 'https://evil.example.com' },
    });
    expect(denied.headers['access-control-allow-origin']).toBeUndefined();
  });

  it('responde rutas desconocidas como Problem Details', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/no-existe' });
    expect(res.statusCode).toBe(404);
    expect(res.headers['content-type']).toContain('application/problem+json');
    const problem = problemDetailsSchema.parse(res.json());
    expect(problem.code).toBe('not_found');
    expect(problem.correlationId).toBeTruthy();
  });

  it('rechaza cuerpos por encima del límite', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/health',
      headers: { 'content-type': 'application/json' },
      payload: JSON.stringify({ data: 'x'.repeat(4096) }),
    });
    expect(res.statusCode).toBe(413);
    expect(res.json()).toMatchObject({ code: 'payload_too_large' });
  });
});
