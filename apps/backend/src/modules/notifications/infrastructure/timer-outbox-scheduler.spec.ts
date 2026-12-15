import { TimerOutboxScheduler } from './timer-outbox-scheduler.js';

describe('planificador', () => {
  it('procesa de una pasada y repite si llegan avisos mientras corre', async () => {
    vi.useFakeTimers();
    try {
      let runs = 0;
      let release: () => void = () => undefined;
      const scheduler = new TimerOutboxScheduler(
        () => {
          runs += 1;
          return new Promise<void>((resolve) => {
            release = resolve;
          });
        },
        () => undefined,
        1000,
      );
      scheduler.kick();
      await vi.advanceTimersByTimeAsync(1);
      expect(runs).toBe(1);
      scheduler.kick();
      await vi.advanceTimersByTimeAsync(1);
      expect(runs).toBe(1);
      release();
      await vi.advanceTimersByTimeAsync(1);
      expect(runs).toBe(2);
      release();
      await vi.advanceTimersByTimeAsync(1);
      scheduler.start();
      await vi.advanceTimersByTimeAsync(1001);
      expect(runs).toBe(3);
      release();
      scheduler.stop();
    } finally {
      vi.useRealTimers();
    }
  });

  it('un fallo se comunica y no rompe el siguiente intento', async () => {
    const errors: unknown[] = [];
    let calls = 0;
    const scheduler = new TimerOutboxScheduler(
      () => {
        calls += 1;
        return calls === 1 ? Promise.reject(new Error('x')) : Promise.resolve();
      },
      (error) => errors.push(error),
    );
    scheduler.kick();
    await vi.waitFor(() => expect(errors).toHaveLength(1));
    scheduler.kick();
    await vi.waitFor(() => expect(calls).toBe(2));
  });
});
