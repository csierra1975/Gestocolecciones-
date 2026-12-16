// API pública del módulo challenges: lo único que otros módulos pueden importar.
export { ChallengesModule } from './challenges.module.js';
// Puerto que los tests de la aplicación completa sustituyen por un fake.
export { CHALLENGE_REPOSITORY } from './application/ports/challenge-repository.js';
export { CHALLENGES_OPERATIONS } from './interface/challenges.openapi.js';
// Caso de uso que achievements usa para la insignia de ganar un reto.
export { CountChallengesWon, PublishChallengeResults } from './application/challenge-use-cases.js';
// Evento que achievements escucha.
export type { ChallengeWon } from './domain/challenge-events.js';
