import { activityRepositoryContract } from './activity-repository.contract.js';
import { InMemoryActivityRepository } from './in-memory-activity-repository.js';

activityRepositoryContract('en memoria', () => Promise.resolve(new InMemoryActivityRepository()));
