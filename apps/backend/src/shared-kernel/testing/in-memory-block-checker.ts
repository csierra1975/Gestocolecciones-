import type { BlockChecker } from '../application/ports/block-checker.js';

/** Bloqueos en memoria para tests de casos de uso: `blocks.block(a, b)`. */
export class InMemoryBlockChecker implements BlockChecker {
  private readonly pairs = new Set<string>();

  block(blockerId: string, blockedId: string): void {
    this.pairs.add(`${blockerId}:${blockedId}`);
  }

  areBlocked(firstId: string, secondId: string): Promise<boolean> {
    return Promise.resolve(
      this.pairs.has(`${firstId}:${secondId}`) || this.pairs.has(`${secondId}:${firstId}`),
    );
  }
}
