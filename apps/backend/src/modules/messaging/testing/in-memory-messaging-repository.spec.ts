import { InMemoryMessagingRepository } from './in-memory-messaging-repository.js';
import { messagingRepositoryContract } from './messaging-repository.contract.js';

messagingRepositoryContract('en memoria', () => Promise.resolve(new InMemoryMessagingRepository()));
