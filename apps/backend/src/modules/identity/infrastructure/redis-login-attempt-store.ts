import { createHash } from 'node:crypto';
import { Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import type { LoginAttemptStore } from '../application/ports/login-attempt-store.js';

/** Espera que se pide mientras Redis no responde: el bloqueo no se puede comprobar. */
export const UNAVAILABLE_LOCK_MS = 60_000;

/**
 * Contadores y bloqueos en Redis, compartidos entre instancias. Las claves llevan el hash
 * del identificador (nunca el email en claro). Si Redis falla, la comprobación del bloqueo
 * falla en cerrado (ADR 067): sin contadores, el código de 6 dígitos del segundo factor
 * quedaría sin límite de intentos. Registrar fallos o aciertos sí deja pasar.
 */
export class RedisLoginAttemptStore implements LoginAttemptStore {
  private readonly logger = new Logger(RedisLoginAttemptStore.name);

  constructor(private readonly redis: Redis) {}

  async lockedForMs(key: string): Promise<number> {
    return this.safely(
      async () => Math.max(0, await this.redis.pttl(lockKey(key))),
      UNAVAILABLE_LOCK_MS,
    );
  }

  async registerFailure(key: string, windowMs: number): Promise<number> {
    return this.safely(async () => {
      const results = await this.redis
        .multi()
        .incr(failuresKey(key))
        .pexpire(failuresKey(key), windowMs)
        .exec();
      return Number(results?.[0]?.[1] ?? 0);
    }, 0);
  }

  async lock(key: string, durationMs: number): Promise<void> {
    await this.safely(() => this.redis.set(lockKey(key), '1', 'PX', durationMs), undefined);
  }

  async clear(key: string): Promise<void> {
    await this.safely(() => this.redis.del(failuresKey(key), lockKey(key)), undefined);
  }

  async trust(key: string, ttlMs: number): Promise<void> {
    await this.safely(() => this.redis.set(trustedKey(key), '1', 'PX', ttlMs), undefined);
  }

  async isTrusted(key: string): Promise<boolean> {
    return this.safely(async () => (await this.redis.exists(trustedKey(key))) === 1, false);
  }

  private async safely<T>(operation: () => Promise<unknown>, fallback: T): Promise<T> {
    try {
      return (await operation()) as T;
    } catch (error) {
      this.logger.warn(
        `Bloqueo de login sin Redis (${error instanceof Error ? error.name : 'error'})`,
      );
      return fallback;
    }
  }
}

const hash = (key: string) => createHash('sha256').update(key).digest('hex');
const failuresKey = (key: string) => `login:failures:${hash(key)}`;
const lockKey = (key: string) => `login:lock:${hash(key)}`;
const trustedKey = (key: string) => `login:trusted:${hash(key)}`;
