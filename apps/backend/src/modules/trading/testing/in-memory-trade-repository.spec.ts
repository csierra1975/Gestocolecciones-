import { InMemoryTradeRepository } from './in-memory-trade-repository.js';
import { tradeRepositoryContract } from './trade-repository.contract.js';

tradeRepositoryContract('en memoria', () => Promise.resolve(new InMemoryTradeRepository()));
