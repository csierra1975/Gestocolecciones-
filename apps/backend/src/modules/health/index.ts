// API pública del módulo: lo único que otros módulos pueden importar.
export { HealthModule } from './health.module.js';
export { HEALTH_INDICATORS, type HealthIndicator } from './application/ports/health-indicator.js';
export { HEALTH_OPERATIONS } from './interface/health.openapi.js';
