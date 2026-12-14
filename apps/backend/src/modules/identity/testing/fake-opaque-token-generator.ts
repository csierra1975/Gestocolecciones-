import type {
  OpaqueToken,
  OpaqueTokenGenerator,
} from '../application/ports/opaque-token-generator.js';

/** Tokens predecibles (`token-1`, `token-2`...) con un hash legible para los tests. */
export class FakeOpaqueTokenGenerator implements OpaqueTokenGenerator {
  private counter = 0;

  generate(): OpaqueToken {
    this.counter += 1;
    const token = `token-${this.counter}`;
    return { token, hash: this.hash(token) };
  }

  hash(token: string): string {
    return `hash(${token})`;
  }
}
