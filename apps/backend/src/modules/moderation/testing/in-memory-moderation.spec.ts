import {
  InMemoryAuditLog,
  InMemoryBlockRepository,
  InMemoryReportRepository,
} from './in-memory-moderation.js';
import { moderationRepositoriesContract } from './moderation-repositories.contract.js';

moderationRepositoriesContract('en memoria', () =>
  Promise.resolve({
    reports: new InMemoryReportRepository(),
    blocks: new InMemoryBlockRepository(),
    audit: new InMemoryAuditLog(),
  }),
);
