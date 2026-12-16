import { InMemoryLoanRepository } from './in-memory-loan-repository.js';
import { loanRepositoryContract } from './loan-repository.contract.js';

loanRepositoryContract('en memoria', () => Promise.resolve(new InMemoryLoanRepository()));
