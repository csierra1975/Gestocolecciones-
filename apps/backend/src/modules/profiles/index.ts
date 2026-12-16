// API pública del módulo profiles: lo único que otros módulos pueden importar.
export { ProfilesModule } from './profiles.module.js';
// Puerto que los tests de la aplicación completa sustituyen por un fake.
export { PROFILE_REPOSITORY } from './application/ports/profile-repository.js';
export { FOLLOW_REPOSITORY } from './application/ports/follow-repository.js';
// Casos de uso que showcase usa para resolver el alias y mostrar quién comparte.
export { FindProfiles, GetMyProfile, GetPublicProfile } from './application/profile-use-cases.js';
// Caso de uso que activity usa para el feed de seguidos.
export { ListFollowees, SeverFollows } from './application/follow-use-cases.js';
export type { Profile } from './domain/profile.js';
export { PROFILES_OPERATIONS } from './interface/profiles.openapi.js';
// Evento que notifications convierte en un aviso.
export type { FollowCreated } from './domain/profile-events.js';
