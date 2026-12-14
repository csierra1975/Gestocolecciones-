import { hash, verify } from '@node-rs/argon2';
import type { PasswordHasher } from '../application/ports/password-hasher.js';

/**
 * Parámetros mínimos recomendados por OWASP para Argon2id: 19 MiB de memoria,
 * 2 iteraciones y 1 hilo. El algoritmo por defecto de la librería es Argon2id.
 */
export const OWASP_ARGON2ID = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;

export class Argon2PasswordHasher implements PasswordHasher {
  constructor(private readonly options: typeof OWASP_ARGON2ID = OWASP_ARGON2ID) {}

  hash(plain: string): Promise<string> {
    return hash(plain, { ...this.options, outputLen: 32 });
  }

  async verify(hashed: string, plain: string): Promise<boolean> {
    try {
      return await verify(hashed, plain);
    } catch {
      return false;
    }
  }
}
