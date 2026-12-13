import type pg from 'pg';
import { PostgresHealthIndicator } from './postgres-health-indicator.js';
import { RedisHealthIndicator } from './redis-health-indicator.js';

describe('PostgresHealthIndicator', () => {
  it('lanza una consulta trivial y propaga el error', async () => {
    const query = vi.fn().mockResolvedValueOnce({ rows: [] }).mockRejectedValueOnce(new Error('x'));
    const indicator = new PostgresHealthIndicator({ query } as unknown as pg.Pool);

    await expect(indicator.check()).resolves.toBeUndefined();
    await expect(indicator.check()).rejects.toThrow('x');
    expect(query).toHaveBeenCalledWith('SELECT 1');
  });
});

describe('RedisHealthIndicator', () => {
  it('acepta PONG y rechaza cualquier otra respuesta', async () => {
    const ping = vi.fn().mockResolvedValueOnce('PONG').mockResolvedValueOnce('NOPE');
    const indicator = new RedisHealthIndicator({ ping });

    await expect(indicator.check()).resolves.toBeUndefined();
    await expect(indicator.check()).rejects.toThrow('NOPE');
  });
});
