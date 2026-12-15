import { InMemoryPhotoRepository } from './in-memory-photo-repository.js';
import { photoRepositoryContract } from './photo-repository.contract.js';

photoRepositoryContract('en memoria', () => {
  const repo = new InMemoryPhotoRepository();
  return Promise.resolve({
    repo,
    removeItem: (itemId) => {
      repo.orphan(itemId);
      return Promise.resolve();
    },
  });
});
