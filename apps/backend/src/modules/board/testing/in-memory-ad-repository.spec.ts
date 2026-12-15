import { InMemoryAdRepository } from './in-memory-ad-repository.js';
import { adRepositoryContract } from './ad-repository.contract.js';

adRepositoryContract('en memoria', () => Promise.resolve(new InMemoryAdRepository()));
