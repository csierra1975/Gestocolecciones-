import type { RecoveryCodeRepository } from '../application/ports/recovery-code-repository.js';

interface StoredCode {
  readonly codeHash: string;
  usedAt: Date | null;
}

export class InMemoryRecoveryCodeRepository implements RecoveryCodeRepository {
  private readonly codes = new Map<string, StoredCode[]>();

  replaceAll(userId: string, codeHashes: readonly string[]): Promise<void> {
    this.codes.set(
      userId,
      codeHashes.map((codeHash) => ({ codeHash, usedAt: null })),
    );
    return Promise.resolve();
  }

  consume(userId: string, codeHash: string, now: Date): Promise<boolean> {
    const code = this.codes
      .get(userId)
      ?.find((candidate) => candidate.codeHash === codeHash && candidate.usedAt === null);
    if (code) {
      code.usedAt = now;
    }
    return Promise.resolve(code !== undefined);
  }

  countUnused(userId: string): Promise<number> {
    return Promise.resolve(
      (this.codes.get(userId) ?? []).filter((code) => code.usedAt === null).length,
    );
  }

  deleteAll(userId: string): Promise<void> {
    this.codes.delete(userId);
    return Promise.resolve();
  }
}
