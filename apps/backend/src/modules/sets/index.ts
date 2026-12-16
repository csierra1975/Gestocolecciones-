// API pública del módulo sets: lo único que otros módulos pueden importar.
export { SetsModule } from './sets.module.js';
// Puerto que los tests de la aplicación completa sustituyen por un fake.
export { SET_REPOSITORY } from './application/ports/ports.js';
export { SETS_OPERATIONS } from './interface/sets.openapi.js';
// Caso de uso que achievements usa para el logro de completar un set.
export { HasCompletedSet } from './application/set-use-cases.js';
