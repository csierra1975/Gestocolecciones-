import { randomUUID } from 'node:crypto';
import type { PasskeyChallengeStore } from '../application/ports/passkey-challenge-store.js';

/** Contrato del puerto PasskeyChallengeStore (memoria y Redis). */
export function passkeyChallengeStoreContract(
  name: string,
  make: () => Promise<{ store: PasskeyChallengeStore; elapse: (ms: number) => Promise<void> }>,
): void {
  describe(`PasskeyChallengeStore contract: ${name}`, () => {
    const challenge = {
      challenge: 'abc',
      userId: '00000000-0000-7000-8000-000000000001',
      purpose: 'registration' as const,
    };

    it('devuelve el reto una sola vez', async () => {
      const { store } = await make();
      const id = randomUUID();
      await store.save(id, challenge, 60_000);

      expect(await store.take(id)).toEqual(challenge);
      expect(await store.take(id)).toBeNull();
      expect(await store.take(randomUUID())).toBeNull();
    });

    it('caduca', async () => {
      const { store, elapse } = await make();
      const id = randomUUID();
      await store.save(id, { ...challenge, userId: null, purpose: 'authentication' }, 50);

      await elapse(80);

      expect(await store.take(id)).toBeNull();
    });
  });
}
