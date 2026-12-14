import { collectionStatsReaderContract } from './collection-stats-reader.contract.js';
import { InMemoryCollectionStatsReader } from './in-memory-collection-stats-reader.js';
import { InMemoryItemRepository } from './in-memory-item-repository.js';

collectionStatsReaderContract('en memoria', () => {
  const repo = new InMemoryItemRepository();
  return Promise.resolve({
    repo,
    reader: new InMemoryCollectionStatsReader(() => repo.allProps()),
  });
});
