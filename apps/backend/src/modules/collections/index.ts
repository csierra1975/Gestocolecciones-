// API pública del módulo collections: lo único que otros módulos pueden importar.
export { CollectionsModule } from './collections.module.js';
// Puertos que los tests de la aplicación completa sustituyen por fakes.
export { COLLECTION_REPOSITORY } from './application/ports/collection-repository.js';
export { ITEM_REPOSITORY } from './application/ports/item-repository.js';
export { COLLECTION_STATS_READER } from './application/ports/collection-stats-reader.js';
export type { ItemAdded } from './domain/item-events.js';
// Caso de uso que media usa para comprobar que un ítem es de la persona.
export { GetItem } from './application/get-item.use-case.js';
export { COLLECTIONS_OPERATIONS } from './interface/collections.openapi.js';
export { ITEMS_OPERATIONS } from './interface/items.openapi.js';
