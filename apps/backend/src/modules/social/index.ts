// API pública del módulo social: lo único que otros módulos pueden importar.
export { SocialModule } from './social.module.js';
// Puertos que los tests de la aplicación completa sustituyen por fakes.
export { COMMENT_REPOSITORY } from './application/ports/comment-repository.js';
export { LIKE_REPOSITORY } from './application/ports/like-repository.js';
export { RATING_REPOSITORY } from './application/ports/rating-repository.js';
export { SOCIAL_OPERATIONS } from './interface/social.openapi.js';
// Evento que notifications convierte en un aviso.
export type { CommentPosted, RatingGiven } from './domain/social-events.js';
// Caso de uso que achievements usa para los logros de valorar.
export { CountRatingsGiven } from './application/rating-use-cases.js';
// Casos de uso que moderation usa para denunciar y retirar comentarios.
export { FindComment, RemoveComment } from './application/comment-use-cases.js';
