import { catalogEntryRepositoryContract } from './catalog-entry-repository.contract.js';
import { InMemoryCatalogEntryRepository } from './in-memory-catalog-entry-repository.js';

catalogEntryRepositoryContract('en memoria', () =>
  Promise.resolve(new InMemoryCatalogEntryRepository()),
);
