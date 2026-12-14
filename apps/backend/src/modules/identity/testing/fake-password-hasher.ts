import type { PasswordHasher } from '../application/ports/password-hasher.js';

/** Hash reversible y rápido para tests: nunca usar fuera de ellos. */
export class FakePasswordHasher implements PasswordHasher {
  hash(plain: string): Promise<string> {
    return Promise.resolve(`hashed:${plain}`);
  }

  verify(hash: string, plain: string): Promise<boolean> {
    return Promise.resolve(hash === `hashed:${plain}`);
  }
}
