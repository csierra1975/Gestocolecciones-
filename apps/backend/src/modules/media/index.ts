// API pública del módulo media: lo único que otros módulos pueden importar.
export { MediaModule } from './media.module.js';
// Puertos que los tests de la aplicación completa sustituyen por fakes.
export { PHOTO_REPOSITORY } from './application/ports/photo-repository.js';
export { PHOTO_STORAGE } from './application/ports/photo-storage.js';
export { MEDIA_OPERATIONS } from './interface/media.openapi.js';
