import { InMemoryCommentRepository } from './in-memory-comment-repository.js';
import { InMemoryLikeRepository } from './in-memory-like-repository.js';
import { socialRepositoriesContract } from './social-repositories.contract.js';

socialRepositoriesContract('en memoria', () =>
  Promise.resolve({
    comments: new InMemoryCommentRepository(),
    likes: new InMemoryLikeRepository(),
  }),
);
