import { Queue } from 'bullmq';
import { inject } from 'vitest';
import { BullMqImportQueue } from './bullmq-import-queue.js';

describe('BullMqImportQueue (BullMQ sobre Redis)', () => {
  const queueName = `imports-test-${process.pid}-${Date.now()}`;
  const redisUrl = inject('redisUrl');

  it('ejecuta cada paso una vez aunque se encole dos veces, y reintenta si falla', async () => {
    const identify = vi.fn(() => Promise.resolve());
    let runAttempts = 0;
    const run = vi.fn(() => {
      runAttempts++;
      return runAttempts === 1 ? Promise.reject(new Error('caída')) : Promise.resolve();
    });
    const exportCollection = vi.fn(() => Promise.resolve());
    const queue = new BullMqImportQueue(
      { identify, run, export: exportCollection },
      { redisUrl, queueName, retryDelayMs: 100 },
    );
    queue.onApplicationBootstrap();
    try {
      await queue.identify('a');
      await queue.identify('a');
      await queue.run('a');
      await queue.export('a');
      await vi.waitFor(
        () => {
          expect(identify).toHaveBeenCalledTimes(1);
          expect(run).toHaveBeenCalledTimes(2);
          expect(exportCollection).toHaveBeenCalledTimes(1);
        },
        { timeout: 20_000, interval: 100 },
      );
      expect(identify).toHaveBeenCalledWith('a');
    } finally {
      await queue.onApplicationShutdown();
      const raw = new Queue(queueName, { connection: { url: redisUrl } });
      await raw.obliterate({ force: true });
      await raw.close();
    }
  });
});
