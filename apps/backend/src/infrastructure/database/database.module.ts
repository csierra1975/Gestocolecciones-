import { Global, Inject, Logger, Module, type OnApplicationShutdown } from '@nestjs/common';
import { drizzle } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { APP_CONFIG, type AppConfig } from '../../config/env.schema.js';
import type { Database } from './database.types.js';
import * as schema from './schema/index.js';

export const PG_POOL = Symbol('PgPool');
export const DRIZZLE = Symbol('Drizzle');
export type { Database };

export function createPool(connectionString: string): pg.Pool {
  const logger = new Logger('PostgreSQL');
  const pool = new pg.Pool({
    connectionString,
    max: 10,
    connectionTimeoutMillis: 3_000,
    idleTimeoutMillis: 30_000,
  });
  // Sin oyente, cortar una conexión inactiva emite un `error` sin capturar y cae el proceso.
  // El pool ya descarta la conexión rota; la siguiente consulta abre otra.
  pool.on('error', (error) => logger.error({ err: error }, 'Conexión con PostgreSQL perdida'));
  return pool;
}

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => createPool(config.DATABASE_URL),
    },
    {
      provide: DRIZZLE,
      inject: [PG_POOL],
      useFactory: (pool: pg.Pool): Database => drizzle(pool, { schema }),
    },
  ],
  exports: [PG_POOL, DRIZZLE],
})
export class DatabaseModule implements OnApplicationShutdown {
  constructor(@Inject(PG_POOL) private readonly pool: pg.Pool) {}

  async onApplicationShutdown(): Promise<void> {
    await this.pool.end();
  }
}
