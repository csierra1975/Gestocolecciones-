import { Logger } from '@nestjs/common';
import { Queue } from 'bullmq';
import { inject } from 'vitest';
import type { RefreshSummary } from '../../application/refresh-catalog-entries.use-case.js';
import { CatalogRefreshScheduler } from './catalog-refresh-scheduler.js';

const SUMMARY: RefreshSummary = { refreshed: 1, missing: 0, skipped: 0, interrupted: false };

describe('CatalogRefreshScheduler (BullMQ sobre Redis)', () => {
  const queueName = `catalog-refresh-test-${process.pid}-${Date.now()}`;
  const redisUrl = inject('redisUrl');

  beforeEach(() => {
    vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  });

  it('ejecuta la pasada periódicamente y un solo planificador aunque arranquen dos réplicas', async () => {
    const execute = vi.fn(() => Promise.resolve(SUMMARY));
    const options = { redisUrl, intervalMs: 300, queueName };
    const first = new CatalogRefreshScheduler({ execute }, options);
    const second = new CatalogRefreshScheduler({ execute }, options);

    await first.onApplicationBootstrap();
    await second.onApplicationBootstrap();
    try {
      await vi.waitFor(() => expect(execute.mock.calls.length).toBeGreaterThanOrEqual(2), {
        timeout: 5_000,
        interval: 50,
      });
      const queue = new Queue(queueName, { connection: { url: redisUrl } });
      expect(await queue.getJobSchedulersCount()).toBe(1);
      await queue.obliterate({ force: true });
      await queue.close();
    } finally {
      await first.onApplicationShutdown();
      await second.onApplicationShutdown();
    }
  });
});
