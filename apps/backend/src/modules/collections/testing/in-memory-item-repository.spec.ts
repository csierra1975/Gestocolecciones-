import { InMemoryItemRepository } from './in-memory-item-repository.js';
import { itemRepositoryContract } from './item-repository.contract.js';

itemRepositoryContract('en memoria', () => Promise.resolve(new InMemoryItemRepository()));
