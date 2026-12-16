import { challengeRepositoryContract } from './challenge-repository.contract.js';
import { InMemoryChallengeRepository } from './in-memory-challenge-repository.js';

challengeRepositoryContract('en memoria', () => Promise.resolve(new InMemoryChallengeRepository()));
