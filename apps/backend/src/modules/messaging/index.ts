// API pública del módulo messaging: lo único que otros módulos pueden importar.
export { MessagingModule } from './messaging.module.js';
// Puerto que los tests de la aplicación completa sustituyen por un fake.
export { MESSAGING_REPOSITORY } from './application/ports/messaging-repository.js';
export { MESSAGING_OPERATIONS } from './interface/messaging.openapi.js';
