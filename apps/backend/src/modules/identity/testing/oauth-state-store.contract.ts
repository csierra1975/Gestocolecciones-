import { randomUUID } from 'node:crypto';
import type { OAuthStateStore, PendingOAuthFlow } from '../application/ports/oauth-state-store.js';

/** Contrato del puerto OAuthStateStore (memoria y Redis). */
export function oauthStateStoreContract(
  name: string,
  make: () => Promise<{ store: OAuthStateStore; elapse: (ms: number) => Promise<void> }>,
): void {
  describe(`OAuthStateStore contract: ${name}`, () => {
    const flow: PendingOAuthFlow = {
      provider: 'google',
      userId: null,
      nonce: 'nonce',
      codeVerifier: 'verifier',
      browserBindingHash: 'binding-hash',
      locale: 'es',
    };

    it('devuelve el flujo una sola vez', async () => {
      const { store } = await make();
      const state = randomUUID();
      await store.save(state, flow, 60_000);

      expect(await store.take(state)).toEqual(flow);
      expect(await store.take(state)).toBeNull();
      expect(await store.take(randomUUID())).toBeNull();
    });

    it('caduca', async () => {
      const { store, elapse } = await make();
      const state = randomUUID();
      await store.save(state, { ...flow, userId: randomUUID() }, 50);

      await elapse(80);

      expect(await store.take(state)).toBeNull();
    });
  });
}
