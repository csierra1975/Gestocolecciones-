// API pública del módulo trading: lo único que otros módulos pueden importar.
export { TradingModule } from './trading.module.js';
// Puerto que los tests de la aplicación completa sustituyen por un fake.
export { TRADE_REPOSITORY } from './application/ports/trade-repository.js';
export { TRADING_OPERATIONS } from './interface/trading.openapi.js';
// Eventos que otros módulos (reputación, avisos) escuchan.
export type { TradeEvent, TradeCompleted } from './domain/trade-events.js';
// Caso de uso que achievements usa para los logros de intercambiar.
export { CountCompletedTrades } from './application/trading-use-cases.js';
