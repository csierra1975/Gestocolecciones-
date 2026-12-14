import type { BreachedPasswordChecker } from '../application/ports/breached-password-checker.js';

/** Fake configurable: las contraseñas de la lista se consideran filtradas. */
export class FakeBreachedPasswordChecker implements BreachedPasswordChecker {
  private readonly breached: Set<string>;

  constructor(breached: Iterable<string> = ['password1234', '123456789012']) {
    this.breached = new Set(breached);
  }

  isBreached(plain: string): Promise<boolean> {
    return Promise.resolve(this.breached.has(plain));
  }
}
