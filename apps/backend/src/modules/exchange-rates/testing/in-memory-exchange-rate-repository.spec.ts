import { exchangeRateRepositoryContract } from './exchange-rate-repository.contract.js';
import { InMemoryExchangeRateRepository } from './in-memory-exchange-rate-repository.js';

exchangeRateRepositoryContract('en memoria', () =>
  Promise.resolve(new InMemoryExchangeRateRepository()),
);
