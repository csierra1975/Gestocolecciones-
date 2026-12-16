import { toPasskeySummary, type PasskeySummary } from './passkey-summary.js';
import type { PasskeyRepository } from './ports/passkey-repository.js';

/** Passkeys de la cuenta autenticada. */
export class ListPasskeys {
  constructor(private readonly passkeys: PasskeyRepository) {}

  async execute(query: { userId: string }): Promise<PasskeySummary[]> {
    return (await this.passkeys.listByUser(query.userId)).map(toPasskeySummary);
  }
}
