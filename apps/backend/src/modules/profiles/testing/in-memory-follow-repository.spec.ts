import { followRepositoryContract } from './follow-repository.contract.js';
import { InMemoryFollowRepository } from './in-memory-follow-repository.js';
import { InMemoryProfileRepository } from './in-memory-profile-repository.js';

followRepositoryContract('en memoria', () => {
  const profiles = new InMemoryProfileRepository();
  return Promise.resolve({ profiles, follows: new InMemoryFollowRepository(profiles) });
});
