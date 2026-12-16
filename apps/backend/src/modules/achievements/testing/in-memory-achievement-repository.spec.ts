import { achievementRepositoryContract } from './achievement-repository.contract.js';
import { InMemoryAchievementRepository } from './in-memory-achievement-repository.js';

achievementRepositoryContract('en memoria', () =>
  Promise.resolve(new InMemoryAchievementRepository()),
);
