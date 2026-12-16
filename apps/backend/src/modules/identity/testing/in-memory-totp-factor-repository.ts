import type { TotpFactorRepository } from '../application/ports/totp-factor-repository.js';
import { TotpFactor } from '../domain/totp-factor.js';

export class InMemoryTotpFactorRepository implements TotpFactorRepository {
  private readonly factors = new Map<string, TotpFactor>();

  findByUser(userId: string): Promise<TotpFactor | null> {
    const factor = this.factors.get(userId);
    return Promise.resolve(factor ? copy(factor) : null);
  }

  save(factor: TotpFactor): Promise<void> {
    this.factors.set(factor.userId, copy(factor));
    return Promise.resolve();
  }

  recordUse(userId: string, step: number): Promise<boolean> {
    const factor = this.factors.get(userId);
    return Promise.resolve(factor ? factor.acceptStep(step) : false);
  }

  delete(userId: string): Promise<void> {
    this.factors.delete(userId);
    return Promise.resolve();
  }
}

function copy(factor: TotpFactor): TotpFactor {
  return TotpFactor.restore(factor.toSnapshot());
}
