import { collectionRepositoryContract } from './collection-repository.contract.js';
import { InMemoryCollectionRepository } from './in-memory-collection-repository.js';

collectionRepositoryContract('en memoria', () =>
  Promise.resolve(new InMemoryCollectionRepository()),
);
