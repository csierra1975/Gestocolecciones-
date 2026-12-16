// API pública del módulo valuation: lo único que otros módulos pueden importar.
export { ValuationModule } from './valuation.module.js';
// Puerto que los tests de la aplicación completa sustituyen por un fake.
export { MARKET_SNAPSHOT_REPOSITORY } from './application/ports/valuation-ports.js';
export { TakeMarketSnapshots } from './application/valuation-use-cases.js';
export { VALUATION_OPERATIONS } from './interface/valuation.openapi.js';
