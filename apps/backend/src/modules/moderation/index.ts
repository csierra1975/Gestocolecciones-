// API pública del módulo moderation: lo único que otros módulos pueden importar.
export { ModerationModule } from './moderation.module.js';
// Puertos que los tests de la aplicación completa sustituyen por fakes.
export { REPORT_REPOSITORY } from './application/ports/report-repository.js';
export { BLOCK_REPOSITORY } from './application/ports/block-repository.js';
export { AUDIT_LOG } from './application/ports/audit-log.js';
// Caso de uso que messaging consulta para no dejar escribir entre personas bloqueadas.
export { AreBlocked } from './application/block-use-cases.js';
// Caso de uso que trading consulta para la reputación (ADR 058).
export { CountConfirmedReports } from './application/report-use-cases.js';
export { MODERATION_OPERATIONS } from './interface/moderation.openapi.js';
