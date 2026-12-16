import { InMemoryItemRepository } from './in-memory-item-repository.js';
import {
  itemReaderContract,
  itemRepositoryContract,
  purchaseSamplesContract,
} from './item-repository.contract.js';

itemRepositoryContract('en memoria', () => Promise.resolve(new InMemoryItemRepository()));

itemReaderContract('en memoria', () => {
  const repo = new InMemoryItemRepository();
  return Promise.resolve({ repo, reader: repo });
});

purchaseSamplesContract('en memoria', () => {
  const repo = new InMemoryItemRepository();
  return Promise.resolve({ repo, reader: repo });
});
