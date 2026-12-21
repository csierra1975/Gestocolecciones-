import { agreementRepositoryContract } from './agreement-repository.contract.js';
import { InMemoryAgreementRepository } from './in-memory-agreement-repository.js';

agreementRepositoryContract('memoria', () => Promise.resolve(new InMemoryAgreementRepository()));
