import { InMemoryProfileRepository } from './in-memory-profile-repository.js';
import { profileRepositoryContract } from './profile-repository.contract.js';

profileRepositoryContract('en memoria', () => Promise.resolve(new InMemoryProfileRepository()));
