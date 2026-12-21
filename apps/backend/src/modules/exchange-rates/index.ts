// API pública del módulo exchange-rates: lo único que otros módulos pueden importar.
export { ExchangeRatesModule } from './exchange-rates.module.js';
export {
  ConvertAmounts,
  RefreshExchangeRates,
  type Conversion,
} from './application/exchange-rate-use-cases.js';
// Puertos que los tests de la aplicación completa sustituyen por fakes.
export {
  EXCHANGE_RATE_REPOSITORY,
  EXCHANGE_RATE_SOURCE,
} from './application/ports/exchange-rate-ports.js';
