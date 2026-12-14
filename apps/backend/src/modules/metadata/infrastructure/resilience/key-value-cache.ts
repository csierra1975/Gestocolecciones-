import type { Redis } from 'ioredis';

/** Caché clave-valor con caducidad, para los decoradores de los proveedores. */
export interface KeyValueCache {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSeconds: number): Promise<void>;
}

/** Caché en Redis. Si Redis falla, se comporta como un fallo de caché (nunca rompe la búsqueda). */
export class RedisKeyValueCache implements KeyValueCache {
  constructor(
    private readonly redis: Redis,
    private readonly prefix = 'metadata:',
  ) {}

  async get(key: string): Promise<string | null> {
    try {
      return await this.redis.get(this.prefix + key);
    } catch {
      return null;
    }
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    try {
      await this.redis.set(this.prefix + key, value, 'EX', ttlSeconds);
    } catch {
      // Sin caché la búsqueda sigue funcionando.
    }
  }
}

/** Caché en memoria para tests (sin caducidad). */
export class InMemoryKeyValueCache implements KeyValueCache {
  readonly entries = new Map<string, string>();

  get(key: string): Promise<string | null> {
    return Promise.resolve(this.entries.get(key) ?? null);
  }

  set(key: string, value: string): Promise<void> {
    this.entries.set(key, value);
    return Promise.resolve();
  }
}
