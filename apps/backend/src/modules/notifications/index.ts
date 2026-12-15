// API pública del módulo notifications: lo único que otros módulos pueden importar.
export { NotificationsModule } from './notifications.module.js';
// Puertos y casos de uso que los tests de la aplicación completa sustituyen o ejecutan.
export { OUTBOX_REPOSITORY } from './application/ports/outbox-repository.js';
export { NOTIFICATION_REPOSITORY } from './application/ports/notification-repository.js';
export { OUTBOX_SCHEDULER } from './application/ports/outbox-scheduler.js';
export { DispatchOutbox } from './application/outbox-use-cases.js';
export { NOTIFICATIONS_OPERATIONS } from './interface/notifications.openapi.js';
export { PREFERENCES_REPOSITORY } from './application/ports/preferences-repository.js';
export { NOTIFICATION_MAILER } from './application/ports/notification-mailer.js';
