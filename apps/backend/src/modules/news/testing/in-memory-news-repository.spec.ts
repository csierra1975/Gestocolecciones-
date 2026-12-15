import { InMemoryNewsRepository } from './in-memory-news-repository.js';
import { newsRepositoryContract } from './news-repository.contract.js';

newsRepositoryContract('en memoria', () => Promise.resolve(new InMemoryNewsRepository()));
