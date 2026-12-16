import { InMemorySetRepository } from './in-memory-set-repository.js';
import { setRepositoryContract } from './set-repository.contract.js';

setRepositoryContract('en memoria', () => Promise.resolve(new InMemorySetRepository()));
