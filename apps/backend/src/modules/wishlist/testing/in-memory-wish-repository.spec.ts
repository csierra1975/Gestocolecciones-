import { InMemoryWishRepository } from './in-memory-wish-repository.js';
import { wishRepositoryContract } from './wish-repository.contract.js';

wishRepositoryContract('en memoria', () => Promise.resolve(new InMemoryWishRepository()));
