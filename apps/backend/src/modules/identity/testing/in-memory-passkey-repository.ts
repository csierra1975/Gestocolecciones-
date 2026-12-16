import type { PasskeyRepository } from '../application/ports/passkey-repository.js';
import { Passkey } from '../domain/passkey.js';

export class InMemoryPasskeyRepository implements PasskeyRepository {
  private readonly passkeys = new Map<string, Passkey>();

  listByUser(userId: string): Promise<Passkey[]> {
    return Promise.resolve(
      [...this.passkeys.values()]
        .filter((passkey) => passkey.userId === userId)
        .sort(
          (a, b) =>
            a.toSnapshot().createdAt.getTime() - b.toSnapshot().createdAt.getTime() ||
            a.id.localeCompare(b.id),
        )
        .map(copy),
    );
  }

  findByCredentialId(credentialId: string): Promise<Passkey | null> {
    const found = [...this.passkeys.values()].find(
      (passkey) => passkey.credentialId === credentialId,
    );
    return Promise.resolve(found ? copy(found) : null);
  }

  save(passkey: Passkey): Promise<boolean> {
    const clash = [...this.passkeys.values()].some(
      (other) => other.credentialId === passkey.credentialId && other.id !== passkey.id,
    );
    if (!clash) {
      this.passkeys.set(passkey.id, copy(passkey));
    }
    return Promise.resolve(!clash);
  }

  delete(userId: string, passkeyId: string): Promise<boolean> {
    const passkey = this.passkeys.get(passkeyId);
    if (passkey?.userId !== userId) {
      return Promise.resolve(false);
    }
    this.passkeys.delete(passkeyId);
    return Promise.resolve(true);
  }
}

function copy(passkey: Passkey): Passkey {
  return Passkey.restore(passkey.toSnapshot());
}
