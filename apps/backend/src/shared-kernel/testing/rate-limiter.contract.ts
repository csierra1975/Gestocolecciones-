import { randomUUID } from 'node:crypto';
import type { RateLimiter } from '../application/ports/rate-limiter.js';

/** Contrato del puerto RateLimiter (memoria y Redis). */
export function rateLimiterContract(
  name: string,
  make: () => Promise<{ limiter: RateLimiter; elapse: (ms: number) => Promise<void> }>,
): void {
  describe(`RateLimiter contract: ${name}`, () => {
    it('permite hasta el límite y después bloquea con tiempo de espera', async () => {
      const { limiter } = await make();
      const key = `contract:${randomUUID()}`;

      const decisions = [];
      for (let i = 0; i < 4; i++) {
        decisions.push(await limiter.hit(key, 3, 60_000));
      }

      expect(decisions.map((d) => d.allowed)).toEqual([true, true, true, false]);
      expect(decisions[0]?.retryAfterMs).toBe(0);
      expect(decisions[3]?.retryAfterMs).toBeGreaterThan(0);
      expect(decisions[3]?.retryAfterMs).toBeLessThanOrEqual(60_000);
    });

    it('cada clave cuenta por separado', async () => {
      const { limiter } = await make();
      const prefix = `contract:${randomUUID()}`;
      await limiter.hit(`${prefix}:a`, 1, 60_000);
      expect((await limiter.hit(`${prefix}:b`, 1, 60_000)).allowed).toBe(true);
      expect((await limiter.hit(`${prefix}:a`, 1, 60_000)).allowed).toBe(false);
    });

    it('la ventana se reinicia al caducar', async () => {
      const { limiter, elapse } = await make();
      const key = `contract:${randomUUID()}`;
      await limiter.hit(key, 1, 50);
      expect((await limiter.hit(key, 1, 50)).allowed).toBe(false);

      await elapse(60);

      expect((await limiter.hit(key, 1, 50)).allowed).toBe(true);
    });
  });
}
