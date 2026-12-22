// API pública del módulo collections: lo único que otros módulos pueden importar.
export { CollectionsModule } from './collections.module.js';
// Puertos que los tests de la aplicación completa sustituyen por fakes.
export { COLLECTION_REPOSITORY } from './application/ports/collection-repository.js';
export { ITEM_REPOSITORY } from './application/ports/item-repository.js';
export { COLLECTION_STATS_READER } from './application/ports/collection-stats-reader.js';
export type { CollectionPublished, ItemAdded } from './domain/item-events.js';
// Caso de uso que activity usa para saber qué parte de su proyección sigue siendo pública.
export { FindPublicContent, type PublicContent } from './application/public-content.use-case.js';
// Caso de uso que media usa para comprobar que un ítem es de la persona.
export { GetItem } from './application/get-item.use-case.js';
// Casos de uso que import-export usa para leer la colección y crear o borrar ítems.
export { GetCollection } from './application/get-collection.use-case.js';
export { AddItem, type AddItemCommand } from './application/add-item.use-case.js';
export { DeleteItem } from './application/delete-item.use-case.js';
// Casos de uso que trading usa para comprobar, copiar y entregar los ítems de un intercambio.
export {
  CopyItemToCollection,
  FindTradableItem,
  ReleaseTradedItem,
  RestoreTradedItem,
  type TradableItem,
} from './application/trade-items.use-cases.js';
// Casos de uso que agreements usa para reservar, liberar y entregar los ítems de un acuerdo.
export {
  HandOverReservedItems,
  ReleaseReservedItems,
  ReserveItems,
} from './application/agreement-items.use-cases.js';
// Caso de uso que achievements usa para los logros de catalogar.
export { CountCataloguedItems } from './application/count-catalogued-items.use-case.js';
export { ListPurchaseSamples } from './application/list-purchase-samples.use-case.js';
export type { PurchaseSample } from './application/ports/item-reader.js';
// Caso de uso que import-export usa para leer los ítems al exportar.
export { BrowseItems } from './application/browse-items.use-case.js';
export { ListItems } from './application/list-items.use-case.js';
// Lecturas de las vistas públicas que usa showcase.
export {
  GetSharedCollection,
  GetSharedItem,
  ListPublicCollections,
  ListSharedItems,
  type SharedCollection,
  type SharedItemPage,
} from './application/shared-collections.use-cases.js';
export { publicCustomFields, type SharedItemView } from './domain/shared-view.js';
export { encodeCursor, decodeCursor } from './interface/item-cursor.js';
export { toConditionDto } from './interface/item.mapper.js';
export type { Item } from './domain/item.js';
export type { Collection } from './domain/collection.js';
export type { CustomField } from './domain/custom-field.js';
export { COLLECTIONS_OPERATIONS } from './interface/collections.openapi.js';
export { ITEMS_OPERATIONS } from './interface/items.openapi.js';
