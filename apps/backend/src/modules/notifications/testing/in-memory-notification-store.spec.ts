import { InMemoryNotificationStore } from './in-memory-notification-store.js';
import { notificationRepositoriesContract } from './notification-repositories.contract.js';

notificationRepositoriesContract('en memoria', () => {
  const store = new InMemoryNotificationStore();
  return Promise.resolve({ outbox: store, notifications: store });
});
