import type { Redis } from 'ioredis';
import type { HealthIndicator } from '../application/ports/health-indicator.js';

export class RedisHealthIndicator implements HealthIndicator {
  readonly name = 'redis';

  constructor(private readonly redis: Pick<Redis, 'ping'>) {}

  async check(): Promise<void> {
    const reply: string = await this.redis.ping();
    if (reply !== 'PONG') {
      throw new Error(`Respuesta inesperada de Redis: ${reply}`);
    }
  }
}
