import { adminActionRepositoryContract } from './admin-action-repository.contract.js';
import { InMemoryAdminActionRepository } from './in-memory-admin-action-repository.js';

adminActionRepositoryContract('InMemoryAdminActionRepository', () =>
  Promise.resolve(new InMemoryAdminActionRepository()),
);
