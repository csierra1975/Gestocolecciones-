import { InMemoryMarketSnapshotRepository } from './in-memory-market-snapshot-repository.js';
import { marketSnapshotRepositoryContract } from './market-snapshot-repository.contract.js';

marketSnapshotRepositoryContract('en memoria', () =>
  Promise.resolve(new InMemoryMarketSnapshotRepository()),
);
