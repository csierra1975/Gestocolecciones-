import { Redis } from 'ioredis';
import { inject } from 'vitest';

/** Cliente del Redis de integración preparado por integration.global-setup.ts. */
export function connectTestRedis(): Redis {
  return new Redis(inject('redisUrl'), { maxRetriesPerRequest: 1 });
}

/** Espera real: Redis caduca claves con su propio reloj. */
export const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
