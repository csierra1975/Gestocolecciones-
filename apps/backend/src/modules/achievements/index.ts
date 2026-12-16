// API pública del módulo achievements: lo único que otros módulos pueden importar.
export { AchievementsModule } from './achievements.module.js';
// Puerto que los tests de la aplicación completa sustituyen por un fake.
export { ACHIEVEMENT_REPOSITORY } from './application/ports/achievement-repository.js';
export { ACHIEVEMENTS_OPERATIONS } from './interface/achievements.openapi.js';
// Evento que notifications convierte en un aviso.
export type { AchievementUnlocked } from './domain/achievement-events.js';
