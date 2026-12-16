// API pública del módulo wishlist: lo único que otros módulos pueden importar.
export { WishlistModule } from './wishlist.module.js';
// Puerto que los tests de la aplicación completa sustituyen por un fake.
export { WISH_REPOSITORY } from './application/ports/wish-repository.js';
export { WISHLIST_OPERATIONS } from './interface/wishlist.openapi.js';
