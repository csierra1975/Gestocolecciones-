// API pública del módulo profiles: lo único que otros módulos pueden importar.
export { ProfilesModule } from './profiles.module.js';
// Puerto que los tests de la aplicación completa sustituyen por un fake.
export { PROFILE_REPOSITORY } from './application/ports/profile-repository.js';
export { PROFILES_OPERATIONS } from './interface/profiles.openapi.js';
