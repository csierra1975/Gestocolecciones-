// API pública del módulo news: lo único que otros módulos pueden importar.
export { NewsModule } from './news.module.js';
// Puerto que los tests de la aplicación completa sustituyen por un fake.
export { NEWS_REPOSITORY } from './application/ports/news-repository.js';
export { FEED_FETCHER } from './application/ports/feed-fetcher.js';
export { NEWS_OPERATIONS } from './interface/news.openapi.js';
