// API pública del módulo activity: lo único que otros módulos pueden importar.
export { ActivityModule } from './activity.module.js';
// Puerto que los tests de la aplicación completa sustituyen por un fake.
export { ACTIVITY_REPOSITORY } from './application/ports/activity-repository.js';
export { ACTIVITY_OPERATIONS } from './interface/activity.openapi.js';
