// API pública del módulo collections: lo único que otros módulos pueden importar.
export { CollectionsModule } from './collections.module.js';
// Puertos que los tests de la aplicación completa sustituyen por fakes.
export { COLLECTION_REPOSITORY } from './application/ports/collection-repository.js';
export { COLLECTIONS_OPERATIONS } from './interface/collections.openapi.js';
