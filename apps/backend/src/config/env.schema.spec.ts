import { InvalidConfigError, loadConfig } from './env.schema.js';

const validEnv = {
  CORS_ORIGINS: 'http://localhost:4200, https://app.example.com',
  DATABASE_URL: 'postgres://u:p@localhost:5432/db',
  REDIS_URL: 'redis://localhost:6379',
};

describe('loadConfig', () => {
  it('aplica valores por defecto y convierte tipos', () => {
    const config = loadConfig({ ...validEnv, PORT: '8080' });
    expect(config.PORT).toBe(8080);
    expect(config.NODE_ENV).toBe('development');
    expect(config.CORS_ORIGINS).toEqual(['http://localhost:4200', 'https://app.example.com']);
  });

  it('no arranca si falta una variable obligatoria y no filtra valores', () => {
    const run = () => loadConfig({ ...validEnv, DATABASE_URL: undefined });
    expect(run).toThrow(InvalidConfigError);
    expect(run).toThrow(/DATABASE_URL/);
  });

  it('rechaza URLs de un esquema inesperado', () => {
    expect(() => loadConfig({ ...validEnv, REDIS_URL: 'http://secret-host:6379' })).toThrow(
      /REDIS_URL/,
    );
  });
});
