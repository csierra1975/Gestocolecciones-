// API pública del módulo board: lo único que otros módulos pueden importar.
export { BoardModule } from './board.module.js';
// Puerto que los tests de la aplicación completa sustituyen por un fake.
export { AD_REPOSITORY } from './application/ports/ad-repository.js';
export { BOARD_OPERATIONS } from './interface/board.openapi.js';
export { ListClosedSalePrices } from './application/board-use-cases.js';
export type { ClosedSalePrice } from './application/ports/ad-repository.js';
