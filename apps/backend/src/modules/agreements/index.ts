// API pública del módulo agreements: lo único que otros módulos pueden importar.
export { AgreementsModule } from './agreements.module.js';
// Puerto que los tests de la aplicación completa sustituyen por un fake.
export { AGREEMENT_REPOSITORY } from './application/ports/agreement-repository.js';
export type { AgreementEvent } from './domain/agreement-events.js';
export { AGREEMENTS_OPERATIONS } from './interface/agreements.openapi.js';
