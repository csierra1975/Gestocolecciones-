import type pg from 'pg';
import type { HealthIndicator } from '../application/ports/health-indicator.js';

export class PostgresHealthIndicator implements HealthIndicator {
  readonly name = 'database';

  constructor(private readonly pool: pg.Pool) {}

  async check(): Promise<void> {
    await this.pool.query('SELECT 1');
  }
}
