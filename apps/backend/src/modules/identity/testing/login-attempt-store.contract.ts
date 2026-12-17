import { randomUUID } from 'node:crypto';
import type { LoginAttemptStore } from '../application/ports/login-attempt-store.js';

/** Contrato del puerto LoginAttemptStore (memoria y Redis). */
export function loginAttemptStoreContract(
  name: string,
  make: () => Promise<{ store: LoginAttemptStore; elapse: (ms: number) => Promise<void> }>,
): void {
  describe(`LoginAttemptStore contract: ${name}`, () => {
    const key = () => `contract:${randomUUID()}`;

    it('cuenta los fallos seguidos de cada clave', async () => {
      const { store } = await make();
      const a = key();
      expect(await store.registerFailure(a, 60_000)).toBe(1);
      expect(await store.registerFailure(a, 60_000)).toBe(2);
      expect(await store.registerFailure(key(), 60_000)).toBe(1);
    });

    it('bloquea durante el tiempo indicado', async () => {
      const { store, elapse } = await make();
      const a = key();
      expect(await store.lockedForMs(a)).toBe(0);

      await store.lock(a, 80);
      const pending = await store.lockedForMs(a);
      expect(pending).toBeGreaterThan(0);
      expect(pending).toBeLessThanOrEqual(80);

      await elapse(100);
      expect(await store.lockedForMs(a)).toBe(0);
    });

    it('olvida los fallos al pasar la ventana', async () => {
      const { store, elapse } = await make();
      const a = key();
      await store.registerFailure(a, 50);
      await elapse(80);
      expect(await store.registerFailure(a, 50)).toBe(1);
    });

    it('recuerda una clave de confianza durante el tiempo indicado', async () => {
      const { store, elapse } = await make();
      const a = key();
      expect(await store.isTrusted(a)).toBe(false);

      await store.trust(a, 50);
      expect(await store.isTrusted(a)).toBe(true);
      expect(await store.isTrusted(key())).toBe(false);

      await elapse(80);
      expect(await store.isTrusted(a)).toBe(false);
    });

    it('clear borra fallos y bloqueo', async () => {
      const { store } = await make();
      const a = key();
      await store.registerFailure(a, 60_000);
      await store.lock(a, 60_000);

      await store.clear(a);

      expect(await store.lockedForMs(a)).toBe(0);
      expect(await store.registerFailure(a, 60_000)).toBe(1);
    });
  });
}
